import { escapeHtml, formatFriendlyDate, localDateISO, MAX_ACTIVITY_CATEGORIES } from '../../js/constants.js';
import { getCardToneMeta, getCategoryTone, searchCategories } from '../../js/categories.js';
import { FLEX_DAY_TIMES, FLEX_MONTH_TIMES, FLEX_TODAY_TIMES, FLEX_WEEK_TIMES, FLEX_WEEKEND_TIMES, UNLIMITED_GROUP_SIZE, defaultMeetupSlot, getFlexibleTimeMode, getMonthEndDateISO, getWeekendEndDateISO, isUnlimitedGroupSize } from '../../js/activity-order.js';
import { HELP_REQUEST_TAG, isHelpRequest, visibleActivityCategories, withHelpRequest } from '../../js/activity-intent.js';
import { calculateDurationMinutes, calculateEndTime, formatMeetupTime } from '../../js/time-values.js';
import { formatExternalUrlDomain, normalizeExternalUrl, normalizeVenueTag } from '../../js/activity-data.js';
import { renderTimeControls, mountTimeControls } from '../../js/ui/time-controls.js';
import { attachAddressAutocomplete } from '../../js/address-search.js';
import { chooseMeetingPoint } from '../../js/ui/meeting-map.js';
import { shareActivity } from '../../js/ui/activity-actions.js';

const STARTER_IDEAS = ['Walk', 'Coffee', 'Board games', 'Football', 'Study', 'Cinema', 'Help moving'];

let abortCtrl = null;

function minutes(t) {
  const [h, m] = String(t || '').split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN;
}

export async function renderCreate(container, ctx) {
  abortCtrl?.abort();
  abortCtrl = new AbortController();
  const signal = abortCtrl.signal;
  const api = ctx.api;
  const user = await api.getSessionUser().catch(() => null);
  if (!user) {
    container.innerHTML = `<div class="ag-empty">
      <h3>Sign in to plan an activity</h3>
      <p>Use Google or Apple — or try the interactive Oslo preview to test everything right away.</p>
      <div class="row-wrap">
        <button type="button" class="btn btn-primary btn-sm" id="ag-c-signin">Sign in</button>
        <button type="button" class="btn btn-outline btn-sm" id="ag-c-preview">Try preview</button>
      </div>
    </div>`;
    container.querySelector('#ag-c-signin').onclick = () => ctx.navigate('profile');
    container.querySelector('#ag-c-preview').onclick = () => ctx.enterPreviewMode();
    return;
  }

  const editingId = ctx.params?.activityId || null;
  const [profile, all] = await Promise.all([
    api.getProfile().catch(() => null),
    editingId ? api.listActivities().catch(() => []) : Promise.resolve([]),
  ]);
  const existing = editingId ? all.find(a => a.id === editingId && a.creator_id === user.id) : null;
  const slot = defaultMeetupSlot();
  const today = localDateISO();
  const tomorrow = localDateISO(1);

  let mode = existing && isHelpRequest(existing) ? 'help' : 'activity';
  let title = existing?.title || ctx.params?.prefillTitle || '';
  let description = existing?.description || ctx.params?.prefillDescription || '';
  let city = existing?.city || ctx.params?.prefillCity || profile?.home_city || 'Oslo';
  let meetingSpot = existing?.meeting_spot || ctx.params?.prefillSpot || '';
  let venueTag = existing?.venue_tag || ctx.params?.prefillVenueTag || '';
  let externalUrl = existing?.external_url || ctx.params?.prefillExternalUrl || '';
  let date = existing?.activity_date || ctx.params?.prefillDate || slot.date;
  let start = String(existing?.start_time || ctx.params?.prefillStart || slot.start).slice(0, 5);
  const prefillEnd = existing?.end_time
    ? String(existing.end_time).slice(0, 5)
    : ctx.params?.prefillEnd
      ? String(ctx.params.prefillEnd).slice(0, 5)
      : ctx.params?.prefillStart
        ? calculateEndTime(minutes(start), 90).endTime
        : slot.end;
  let duration = calculateDurationMinutes(minutes(start), minutes(prefillEnd)) ?? 90;
  let whenTab = (existing ? getFlexibleTimeMode(existing) : ctx.params?.prefillFlexWindow) ? 'flex' : 'exact';
  let flexWindow = (existing ? getFlexibleTimeMode(existing) : ctx.params?.prefillFlexWindow) || 'weekend';
  let selectedCats = new Set(existing ? visibleActivityCategories(existing) : (ctx.params?.prefillCategories || []));
  const rawMax = existing?.max_people ?? ctx.params?.prefillMaxPeople ?? null;
  let limitGroup = rawMax != null && !isUnlimitedGroupSize(rawMax);
  let maxPeople = limitGroup ? Number(rawMax) : 4;
  let pin = existing?.meeting_lat != null && existing?.meeting_lng != null ? { lat: Number(existing.meeting_lat), lng: Number(existing.meeting_lng) } : null;

  const endInfo = () => calculateEndTime(minutes(start), duration);

  const previewHtml = () => {
    const cats = [...selectedCats];
    const toneMeta = getCardToneMeta({ categories: cats });
    const e = endInfo();
    const top = whenTab === 'flex' ? 'Flex' : start;
    const bot = whenTab === 'flex' ? (flexWindow === 'today' ? 'Today' : flexWindow === 'weekend' ? 'Wknd' : flexWindow === 'week' ? 'Week' : 'Month') : (e.endTime || '--:--');
    return `<div class="ag-card card-tone-${toneMeta.primaryTone} ag-preview-card" data-stripe-count="${toneMeta.stripeTones.length}" style="${toneMeta.stripeStyle}">
      <div class="ag-card-body-btn">
        <div class="ag-time-tile tone-${toneMeta.primaryTone}">
          <span class="ag-time-top">${escapeHtml(top)}</span>
          <span class="ag-time-bottom">${escapeHtml(bot)}</span>
        </div>
        <div class="ag-card-main">
          ${mode === 'help' ? '<span class="ag-help-label">Looking for help</span>' : ''}
          <h3 class="ag-card-title">${escapeHtml(title.trim() || 'Your activity title')}</h3>
          <div class="ag-card-spot">${escapeHtml([meetingSpot.trim() || 'Meeting place', city.trim() || 'City'].filter(Boolean).join(' · '))}</div>
          <div class="ag-card-meta-row">
            ${cats[0] ? `<span class="pill pill-xs tone-${getCategoryTone(cats[0])}">${escapeHtml(cats[0])}</span>` : ''}
            ${venueTag.trim().replace(/^@+/, '') ? `<span class="ag-venue-pill">@${escapeHtml(venueTag.trim().replace(/^@+/, ''))}${externalUrl.trim() ? ' ↗' : ''}</span>` : ''}
            <span class="ag-spot-meter">${limitGroup ? `1/${maxPeople} going` : 'Open group'}</span>
          </div>
        </div>
      </div>
    </div>`;
  };

  container.innerHTML = `
    <div class="ag-page-head-row">
      <div class="ag-page-head">
        <h1 class="ag-h1">${existing ? 'Edit activity' : 'New plan'}</h1>
        <p class="ag-sub">Live card preview updates as you type.</p>
      </div>
      ${existing || ctx.params?.from === 'calendar' ? '<button type="button" class="btn btn-outline btn-sm" id="ag-c-back">Back</button>' : ''}
    </div>

    <div id="ag-c-preview">${previewHtml()}</div>

    <form id="ag-c-form" class="ag-surface-card stack-md">
      <div class="ag-segmented">
        <button type="button" data-mode="activity" class="${mode === 'activity' ? 'is-active' : ''}">Plan an activity</button>
        <button type="button" data-mode="help" class="${mode === 'help' ? 'is-active' : ''}">Ask for help</button>
      </div>

      <div class="field">
        <label class="label" for="ag-c-title">${mode === 'help' ? 'Help needed' : 'What are you doing?'}</label>
        <input id="ag-c-title" class="input" maxlength="90" required value="${escapeHtml(title)}" placeholder="e.g. Coffee &amp; walk by Akerselva" />
        <div class="ag-scroll-strip">
          ${STARTER_IDEAS.map(idea => `<button type="button" class="ag-chip" data-idea="${escapeHtml(idea)}">${escapeHtml(idea)}</button>`).join('')}
        </div>
      </div>

      <div class="field">
        <label class="label" for="ag-c-cat-search">Categories <span class="hint">(${selectedCats.size}/${MAX_ACTIVITY_CATEGORIES})</span></label>
        <div class="row-wrap" id="ag-c-selected"></div>
        <input id="ag-c-cat-search" class="input" type="search" placeholder="Add tags (Walk, Coffee, Free…)" />
        <div class="row-wrap" id="ag-c-cat-results"></div>
      </div>

      <div class="field">
        <span class="label">When</span>
        <div class="ag-segmented">
          <button type="button" data-when="exact" class="${whenTab === 'exact' ? 'is-active' : ''}">Exact time</button>
          <button type="button" data-when="flex" class="${whenTab === 'flex' ? 'is-active' : ''}">Flexible</button>
        </div>
        <div id="ag-c-exact" class="stack-sm${whenTab === 'flex' ? ' hidden' : ''}">
          <div class="row-wrap">
            <button type="button" class="ag-chip" data-qdate="${today}">Today</button>
            <button type="button" class="ag-chip" data-qdate="${tomorrow}">Tomorrow</button>
          </div>
          <input id="ag-c-date" class="input" type="date" value="${escapeHtml(date)}" required />
          ${renderTimeControls({ start, duration })}
          <div class="row-between">
            <span class="hint" id="ag-c-end-hint"></span>
            <span class="hint" style="font-size:0.72rem;">Scroll digits or tap to type</span>
          </div>
        </div>
        <div id="ag-c-flex" class="row-wrap${whenTab === 'exact' ? ' hidden' : ''}">
          ${[
            { k: 'today', l: 'Today' },
            { k: 'weekend', l: 'This weekend' },
            { k: 'week', l: 'This week' },
            { k: 'month', l: 'This month' },
          ].map(w => `<button type="button" class="ag-chip${flexWindow === w.k ? ' is-active' : ''}" data-flex="${w.k}">${w.l}</button>`).join('')}
        </div>
      </div>

      <div class="field">
        <label class="label" for="ag-c-city">City</label>
        <div class="address-input-wrap"><input id="ag-c-city" class="input" maxlength="120" required value="${escapeHtml(city)}" placeholder="Oslo" /></div>
      </div>

      <div class="field">
        <label class="label" for="ag-c-spot">Meeting place</label>
        <div class="address-input-wrap"><input id="ag-c-spot" class="input" maxlength="300" required value="${escapeHtml(meetingSpot)}" placeholder="Search address or spot…" /></div>
        <div class="row-wrap">
          <button type="button" class="btn btn-outline btn-sm" id="ag-c-map">Choose on map</button>
          <span class="hint" id="ag-c-pin-status">${pin ? 'Map pin selected' : ''}</span>
        </div>
      </div>

      <div class="field">
        <label class="label" for="ag-c-venue">@Place / Venue <span class="hint">optional</span></label>
        <div class="ag-at-input-wrap">
          <span class="ag-at-prefix" aria-hidden="true">@</span>
          <input id="ag-c-venue" class="input ag-at-input" maxlength="80" value="${escapeHtml(venueTag)}" placeholder="SATS Solli, Deichman Bjørvika…" />
        </div>
        <input id="ag-c-url" class="input" type="url" maxlength="500" value="${escapeHtml(externalUrl)}" placeholder="Class, event, or venue link (https://… optional)" aria-label="Class, event, or venue link" />
        <p class="hint">Other apps provide the activity. Wanna Join? provides the company.</p>
      </div>

      <div class="field">
        <label class="label" for="ag-c-desc">Description <span class="hint">optional</span></label>
        <textarea id="ag-c-desc" class="textarea" maxlength="2000" placeholder="What’s the plan, anything to bring, any cost?">${escapeHtml(description)}</textarea>
      </div>

      <div class="field">
        <label class="ag-toggle-row" for="ag-c-limit-toggle">
          <span class="label">Limit group size</span>
          <span class="ag-switch"><input type="checkbox" id="ag-c-limit-toggle"${limitGroup ? ' checked' : ''} /><span></span></span>
        </label>
        <div id="ag-c-limit-wrap" class="row-between${limitGroup ? '' : ' hidden'}">
          <span class="hint">${mode === 'help' ? 'Helpers needed' : 'Total spots incl. you'}</span>
          <div class="ag-stepper">
            <button type="button" id="ag-c-minus" aria-label="Decrease">−</button>
            <strong id="ag-c-max-val">${maxPeople}</strong>
            <button type="button" id="ag-c-plus" aria-label="Increase">+</button>
          </div>
        </div>
      </div>

      <p id="ag-c-error" class="hint card-danger hidden" role="alert"></p>
      <button type="button" class="btn btn-outline btn-sm hidden" id="ag-c-reload">Reload latest version</button>
      <button type="submit" class="btn btn-primary btn-full" id="ag-c-submit">${existing ? 'Save changes' : 'Publish plan'}</button>
    </form>
  `;

  const updatePreview = () => {
    container.querySelector('#ag-c-preview').innerHTML = previewHtml();
    const e = endInfo();
    const hintEl = container.querySelector('#ag-c-end-hint');
    if (hintEl) {
      hintEl.textContent = e.endTime ? `Ends at ${e.endTime}${e.nextDay ? ' (next day)' : ''}` : 'Choose a valid time';
    }
  };
  const timeControls = mountTimeControls(container, {
    signal,
    onChange(result) {
      if (result.startMinutes !== null) start = formatMeetupTime(result.startMinutes);
      if (result.durationMinutes !== null) duration = result.durationMinutes;
      updatePreview();
    },
  });
  timeControls.setEnabled(whenTab === 'exact');
  timeControls.sync();

  const paintCats = (q = '') => {
    const selWrap = container.querySelector('#ag-c-selected');
    selWrap.innerHTML = [...selectedCats].map(c => `<button type="button" class="pill pill-btn tone-${getCategoryTone(c)}" data-rm-cat="${escapeHtml(c)}">${escapeHtml(c)} ×</button>`).join('');
    selWrap.querySelectorAll('[data-rm-cat]').forEach(btn => {
      btn.onclick = () => { selectedCats.delete(btn.dataset.rmCat); paintCats(q); updatePreview(); };
    });
    const resWrap = container.querySelector('#ag-c-cat-results');
    const hits = searchCategories(q).filter(c => !selectedCats.has(c)).slice(0, q ? 10 : 8);
    resWrap.innerHTML = hits.map(c => `<button type="button" class="pill pill-xs pill-btn tone-${getCategoryTone(c)}" data-add-cat="${escapeHtml(c)}">+ ${escapeHtml(c)}</button>`).join('');
    resWrap.querySelectorAll('[data-add-cat]').forEach(btn => {
      btn.onclick = () => {
        if (selectedCats.size >= MAX_ACTIVITY_CATEGORIES) { ctx.showToast(`Max ${MAX_ACTIVITY_CATEGORIES} categories.`, true); return; }
        selectedCats.add(btn.dataset.addCat);
        paintCats(container.querySelector('#ag-c-cat-search').value);
        updatePreview();
      };
    });
  };
  paintCats();
  updatePreview();

  container.querySelector('#ag-c-back')?.addEventListener('click', () => ctx.navigate(ctx.params?.from === 'calendar' ? 'calendar' : 'explore'));
  container.querySelectorAll('[data-mode]').forEach(btn => {
    btn.onclick = () => {
      mode = btn.dataset.mode;
      container.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('is-active', b.dataset.mode === mode));
      updatePreview();
    };
  });
  container.querySelectorAll('[data-idea]').forEach(btn => {
    btn.onclick = () => {
      title = btn.dataset.idea;
      container.querySelector('#ag-c-title').value = title;
      if (btn.dataset.idea === 'Help moving') mode = 'help';
      selectedCats.add(btn.dataset.idea === 'Help moving' ? 'Helping' : btn.dataset.idea);
      paintCats();
      updatePreview();
    };
  });
  container.querySelector('#ag-c-title').oninput = (e) => { title = e.target.value; updatePreview(); };
  container.querySelector('#ag-c-cat-search').oninput = (e) => paintCats(e.target.value);
  container.querySelector('#ag-c-desc').oninput = (e) => { description = e.target.value; };
  container.querySelector('#ag-c-city').oninput = (e) => { city = e.target.value; updatePreview(); };
  container.querySelector('#ag-c-spot').oninput = (e) => { meetingSpot = e.target.value; updatePreview(); };
  container.querySelector('#ag-c-venue').oninput = (e) => { venueTag = e.target.value; updatePreview(); };
  container.querySelector('#ag-c-url').oninput = (e) => { externalUrl = e.target.value; updatePreview(); };
  container.querySelector('#ag-c-date').oninput = (e) => { date = e.target.value; updatePreview(); };
  container.querySelectorAll('[data-qdate]').forEach(btn => {
    btn.onclick = () => { date = btn.dataset.qdate; container.querySelector('#ag-c-date').value = date; updatePreview(); };
  });
  container.querySelectorAll('[data-when]').forEach(btn => {
    btn.onclick = () => {
      whenTab = btn.dataset.when;
      container.querySelectorAll('[data-when]').forEach(b => b.classList.toggle('is-active', b.dataset.when === whenTab));
      container.querySelector('#ag-c-exact').classList.toggle('hidden', whenTab !== 'exact');
      container.querySelector('#ag-c-flex').classList.toggle('hidden', whenTab !== 'flex');
      timeControls.setEnabled(whenTab === 'exact');
      updatePreview();
    };
  });
  container.querySelector('#ag-c-reload').onclick = () => ctx.navigate('create', { activityId: editingId });
  container.querySelectorAll('[data-flex]').forEach(btn => {
    btn.onclick = () => {
      flexWindow = btn.dataset.flex;
      container.querySelectorAll('[data-flex]').forEach(b => b.classList.toggle('is-active', b.dataset.flex === flexWindow));
      updatePreview();
    };
  });
  container.querySelector('#ag-c-limit-toggle').onchange = (e) => {
    limitGroup = e.target.checked;
    container.querySelector('#ag-c-limit-wrap').classList.toggle('hidden', !limitGroup);
    updatePreview();
  };
  container.querySelector('#ag-c-minus').onclick = () => { maxPeople = Math.max(2, maxPeople - 1); container.querySelector('#ag-c-max-val').textContent = String(maxPeople); updatePreview(); };
  container.querySelector('#ag-c-plus').onclick = () => { maxPeople = Math.min(12, maxPeople + 1); container.querySelector('#ag-c-max-val').textContent = String(maxPeople); updatePreview(); };

  attachAddressAutocomplete(container.querySelector('#ag-c-city'), {
    mode: 'city',
    signal,
    onSelect: (res) => { city = res.primary; container.querySelector('#ag-c-city').value = city; updatePreview(); },
  });
  attachAddressAutocomplete(container.querySelector('#ag-c-spot'), {
    mode: 'place',
    getCity: () => city,
    signal,
    onSelect: (res) => {
      meetingSpot = res.primary;
      container.querySelector('#ag-c-spot').value = meetingSpot;
      if (res.lat != null && res.lng != null) {
        pin = { lat: res.lat, lng: res.lng };
        container.querySelector('#ag-c-pin-status').textContent = 'Map pin selected';
      }
      updatePreview();
    },
  });
  container.querySelector('#ag-c-map').onclick = async () => {
    const picked = await chooseMeetingPoint({ initialPin: pin, city, ctx });
    if (picked) {
      pin = { lat: picked.lat, lng: picked.lng };
      container.querySelector('#ag-c-pin-status').textContent = 'Map pin selected';
      if (picked.label && !meetingSpot) {
        meetingSpot = picked.label;
        container.querySelector('#ag-c-spot').value = meetingSpot;
      }
      updatePreview();
    }
  };

  container.querySelector('#ag-c-form').onsubmit = async (e) => {
    e.preventDefault();
    const errEl = container.querySelector('#ag-c-error');
    const reloadBtn = container.querySelector('#ag-c-reload');
    const submitBtn = container.querySelector('#ag-c-submit');
    errEl.classList.add('hidden');
    reloadBtn.classList.add('hidden');
    if (whenTab === 'exact') timeControls.flush();

    const finalCats = withHelpRequest([...selectedCats], mode === 'help');
    if (!finalCats.length) finalCats.push('Social');
    if (mode === 'help' && !finalCats.includes(HELP_REQUEST_TAG)) finalCats.push(HELP_REQUEST_TAG);

    let actDate = date;
    let actStart = `${formatMeetupTime(minutes(start))}:00`;
    let actEnd = `${endInfo().endTime}:00`;
    if (whenTab === 'flex') {
      const map = {
        today: [today, FLEX_TODAY_TIMES],
        weekend: [getWeekendEndDateISO(today), FLEX_WEEKEND_TIMES],
        week: [localDateISO(6), FLEX_WEEK_TIMES],
        month: [getMonthEndDateISO(today), FLEX_MONTH_TIMES],
      };
      const [d, t] = map[flexWindow] || map.weekend;
      actDate = d;
      actStart = `${t.start}:00`;
      actEnd = `${t.end}:00`;
    } else if (!endInfo().endTime) {
      errEl.textContent = 'Please choose a valid start time and duration.';
      errEl.classList.remove('hidden');
      return;
    }

    let cleanVenue = null;
    let cleanUrl = null;
    try {
      cleanVenue = normalizeVenueTag(venueTag);
      cleanUrl = normalizeExternalUrl(externalUrl);
    } catch (valErr) {
      errEl.textContent = valErr.message || 'Check your @Place or link.';
      errEl.classList.remove('hidden');
      return;
    }

    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      city: city.trim(),
      meeting_spot: meetingSpot.trim(),
      venue_tag: cleanVenue,
      external_url: cleanUrl,
      activity_date: actDate,
      start_time: actStart,
      end_time: actEnd,
      max_people: limitGroup ? maxPeople : UNLIMITED_GROUP_SIZE,
      categories: finalCats,
      meeting_lat: pin?.lat ?? null,
      meeting_lng: pin?.lng ?? null,
    };

    submitBtn.disabled = true;
    submitBtn.textContent = existing ? 'Saving…' : 'Publishing…';
    try {
      const saved = existing
        ? await api.updateActivity(existing.id, payload, existing.updated_at)
        : await api.createActivity(payload);
      ctx.refreshHeader();
      if (existing) {
        ctx.showToast('Activity updated.');
        ctx.navigate('meetups');
      } else {
        const merged = { ...payload, ...(saved || {}) };
        ctx.openSheet('Plan is live! 🎉', `
          <p class="compact-copy"><strong>${escapeHtml(merged.title)}</strong> is now open for people nearby to join.</p>
          <div class="row-wrap">
            <button type="button" class="btn btn-primary btn-sm" id="ag-pub-share">Share invite</button>
            <button type="button" class="btn btn-outline btn-sm" id="ag-pub-done">See Meetups</button>
          </div>
        `);
        document.getElementById('ag-pub-share')?.addEventListener('click', () => shareActivity(merged, ctx));
        document.getElementById('ag-pub-done')?.addEventListener('click', () => { ctx.closeSheet(); ctx.navigate('meetups'); });
      }
    } catch (err) {
      const msg = err.message || 'Could not save plan.';
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
      if (existing && /updated|conflict|changed|revision/i.test(msg)) reloadBtn.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = existing ? 'Save changes' : 'Publish plan';
    }
  };
}


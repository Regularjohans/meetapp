import { MAX_ACTIVITY_CATEGORIES, escapeHtml, localDateISO } from '../constants.js';
import { defaultMeetupSlot } from '../activity-order.js';
import { mountCategoryPicker, cleanupCategoryPickers } from './category-picker.js';
import { getCardToneMeta, getCategoryTone } from '../categories.js';
import { SHARE_ICON, shareActivity } from './activity-actions.js';
import { store } from '../store.js';

const POST_STARTERS = [
  { category: 'Walk', label: 'Walk', placeholder: 'e.g. A walk by the river' },
  { category: 'Drink / Coffee', label: 'Coffee', placeholder: 'e.g. Quick coffee at a cozy café' },
  { category: 'Workout', label: 'Workout', placeholder: 'e.g. Gym session or quick run' },
  { category: 'Board games', label: 'Board games', placeholder: 'e.g. Board games & chill' },
  { category: 'Talking', label: 'Hang out', placeholder: 'e.g. Hang out and chat' },
  { category: 'Dog walk', label: 'Dog walk', placeholder: 'e.g. Dog walk in the park' },
  { category: 'Help', label: 'Help', placeholder: 'e.g. Need an extra pair of hands' },
  { category: 'Urgent', label: 'Urgent', placeholder: 'e.g. Quick urgent favor nearby' },
];

const BACK_ICON = '<svg class="back-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></svg>';
const LAST_CITY_STORAGE_KEY = 'wannajoin_last_city_v1';

function getLastCity() {
  try { return globalThis.localStorage?.getItem(LAST_CITY_STORAGE_KEY) || ''; } catch { return ''; }
}
function saveLastCity(city) {
  const trimmed = String(city || '').trim();
  if (!trimmed) return;
  try { globalThis.localStorage?.setItem(LAST_CITY_STORAGE_KEY, trimmed); } catch {}
}

function minutes(time) {
  const [hours, mins] = String(time || '').split(':').map(Number);
  return Number.isFinite(hours) && Number.isFinite(mins) ? hours * 60 + mins : NaN;
}
function clock(value) { return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`; }
function durationOptions(count, selected) {
  return Array.from({ length: count }, (_, value) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${String(value).padStart(2, '0')}</option>`).join('');
}

export async function renderPost(container, ctx) {
  cleanupCategoryPickers();
  const user = await store.getSessionUser();
  const activityId = ctx.params?.activityId;
  const editing = Boolean(activityId);
  const back = () => editing ? ctx.navigate('comments', { activityId, from: ctx.params?.from || 'active' }) : ctx.navigate('explore');
  if (!store.isDemoMode() && !user) {
    container.innerHTML = `<h1 class="section-heading">${editing ? 'Edit' : 'Create'} activity</h1>
      <div class="card stack-md"><p class="compact-copy">Sign in with Google or Apple to ${editing ? 'edit your activity' : 'make a plan'}.</p>
        <button type="button" class="btn btn-primary btn-full" id="post-auth-gate-btn">Sign in to continue</button></div>`;
    container.querySelector('#post-auth-gate-btn').onclick = () => ctx.requireAuth('post', ctx.params);
    return;
  }
  const [profile, activities] = await Promise.all([store.getProfile(), editing ? store.listActivities() : []]);
  const existing = editing ? activities.find(activity => activity.id === activityId) : null;
  if (editing && (!existing || existing.creator_id !== user?.id)) {
    container.innerHTML = `<button type="button" id="post-back" class="back-btn">${BACK_ICON}<span>Activity</span></button><p class="card">${existing ? 'Only the host can edit this activity.' : 'This activity is no longer available.'}</p>`;
    container.querySelector('#post-back').onclick = back;
    return;
  }
  const today = localDateISO();
  const tomorrow = localDateISO(1);
  const selectedCategories = new Set(existing?.categories || (existing?.category ? [existing.category] : ctx.params?.prefillCategory ? [ctx.params.prefillCategory] : []));
  const slot = defaultMeetupSlot();
  const date = existing?.activity_date || slot.date;
  const start = String(existing?.start_time || slot.start).slice(0, 5);
  const end = String(existing?.end_time || slot.end).slice(0, 5);
  const duration = minutes(end) - minutes(start);
  const maxPeople = existing?.max_people || 2;
  const expectedUpdatedAt = existing?.updated_at;
  let meetingPin = existing?.meeting_lat != null && existing?.meeting_lng != null
    ? { lat: Number(existing.meeting_lat), lng: Number(existing.meeting_lng) } : null;

  container.innerHTML = `
    <button type="button" id="post-back" class="back-btn">${BACK_ICON}<span>${editing ? 'Activity' : 'Activities'}</span></button>
    <div><h1 class="section-heading">${editing ? 'Edit activity' : 'What’s the plan?'}</h1>
      ${editing ? '' : '<p class="section-sub">Say what, where, and when. Someone can join.</p>'}</div>
    <form id="post-activity-form" class="card stack-md post-live-card">
      ${editing ? '' : `<div class="field">
        <span class="label">Quick start <span class="hint">optional</span></span>
        <div class="post-starter-strip" id="post-starters" role="group" aria-label="Quick activity starters">
          ${POST_STARTERS.map((s) => {
            const tone = getCategoryTone(s.category);
            const active = selectedCategories.has(s.category);
            return `<button type="button" class="vibe-chip vibe-tone-${tone} ${active ? 'is-active' : ''}" data-post-starter="${escapeHtml(s.category)}" data-starter-placeholder="${escapeHtml(s.placeholder)}" aria-pressed="${active}"><span class="vibe-dot" aria-hidden="true"></span><span>${escapeHtml(s.label)}</span></button>`;
          }).join('')}
        </div>
      </div>`}
      <div class="field"><label class="label" for="post-title">Activity</label>
        <input id="post-title" class="input" name="title" type="text" maxlength="90" required
          value="${escapeHtml(existing?.title || ctx.params?.prefillTitle || '')}" placeholder="e.g. A walk by the river" /></div>
      <div class="field"><label class="label" for="post-description">Description <span class="hint">optional</span></label>
        <textarea id="post-description" class="textarea" name="description" maxlength="2000" rows="2" placeholder="Anything people should know?">${escapeHtml(existing?.description || '')}</textarea></div>
      <div class="field"><span class="label">Categories <span class="hint">optional</span></span>
        <div id="post-category-picker"></div></div>
      <div id="in-person-fields" class="stack-sm">
        <div class="field"><label class="label" for="post-city">City</label>
          <input id="post-city" class="input" name="city" type="text" maxlength="120" required
            value="${escapeHtml(existing?.city || getLastCity() || profile?.home_city || '')}" placeholder="e.g. Oslo" /></div>
        <div class="field"><label class="label" for="post-spot">Meeting place</label>
          <input id="post-spot" class="input" name="meeting_spot" type="text" maxlength="300" required
            value="${escapeHtml(existing?.meeting_spot || '')}" placeholder="Address or meeting-place description" /></div>
        <div class="stack-sm">
          <div class="row-wrap"><button type="button" id="post-pin-location" class="btn btn-outline btn-sm">Choose on map</button><span id="post-pin-status" class="hint hidden">Pin selected</span><button type="button" id="post-remove-pin" class="btn-link hidden">Remove pin</button></div>
          <p id="post-pin-error" class="hint comments-error hidden" role="alert"></p>
        </div>
      </div>
      <div class="field"><label class="label" for="post-date">Day</label>
        <div class="row-wrap">
          <button type="button" class="chip ${date === today ? 'is-active' : ''}" data-quick-date="${today}" aria-pressed="${date === today}">Today</button>
          <button type="button" class="chip ${date === tomorrow ? 'is-active' : ''}" data-quick-date="${tomorrow}" aria-pressed="${date === tomorrow}">Tomorrow</button>
        </div>
        <input id="post-date" class="input" name="activity_date" type="date" ${editing ? '' : `min="${today}"`} value="${escapeHtml(date)}" required />
      </div>
      <div class="field-grid post-time-fields">
        <div class="field"><label class="label" for="post-start">Meetup time</label>
          <input id="post-start" class="input" name="start_time" type="time" value="${escapeHtml(start)}" required /></div>
        <div class="field"><span id="post-duration-label" class="label">Duration</span>
          <div class="row-wrap duration-chips" role="group" aria-label="Quick duration">
            <button type="button" class="chip chip-sm" data-quick-duration="30" aria-pressed="false">30m</button>
            <button type="button" class="chip chip-sm" data-quick-duration="60" aria-pressed="false">1h</button>
            <button type="button" class="chip chip-sm" data-quick-duration="120" aria-pressed="false">2h</button>
          </div>
          <div class="duration-clock" role="group" aria-labelledby="post-duration-label">
            <label class="sr-only" for="post-duration-hours">Hours</label>
            <select id="post-duration-hours" class="select" name="duration_hours" required>${durationOptions(24, Math.floor(duration / 60))}</select>
            <span aria-hidden="true">:</span>
            <label class="sr-only" for="post-duration-minutes">Minutes</label>
            <select id="post-duration-minutes" class="select" name="duration_minutes" aria-describedby="post-end-label" required>${durationOptions(60, duration % 60)}</select>
          </div></div>
      </div>
      <input id="post-end" name="end_time" type="hidden" value="${escapeHtml(end)}" />
      <p id="post-end-label" class="hint compact-copy" aria-live="polite">Ends at ${escapeHtml(end)}</p>
      <details class="disclosure" id="post-options">
        <summary>More options <span class="hint">Group size</span></summary>
        <div class="stack-md disclosure-body">
          <div class="field"><label class="label" for="post-max">People, including you</label>
            <input id="post-max" class="input" name="max_people" type="number" min="2" max="12" value="${maxPeople}" required /></div>
        </div>
      </details>
      <p id="post-summary" class="hint compact-copy"></p>
      <div id="post-error" class="stack-sm hidden"><p class="hint comments-error compact-copy" id="post-error-message" role="alert"></p><button type="button" class="btn btn-outline btn-sm hidden" id="post-reload">Reload latest version</button></div>
      <button id="post-submit-btn" type="submit" class="btn btn-primary btn-full">${editing ? 'Save changes' : 'Post activity'}</button>
    </form>`;

  container.querySelector('#post-back').onclick = back;
  const form = container.querySelector('#post-activity-form');
  const titleInput = container.querySelector('#post-title');
  const syncFormTone = () => {
    if (selectedCategories.size > 0) {
      const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta({ categories: [...selectedCategories] });
      form.className = `card stack-md post-live-card card-tone-${primaryTone}`;
      form.dataset.stripeCount = String(stripeTones.length);
      form.setAttribute('style', stripeStyle);
    } else {
      form.className = 'card stack-md post-live-card';
      delete form.dataset.stripeCount;
      form.removeAttribute('style');
    }
    container.querySelectorAll('[data-post-starter]').forEach((btn) => {
      const active = selectedCategories.has(btn.dataset.postStarter);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  };
  const picker = mountCategoryPicker(container.querySelector('#post-category-picker'), {
    id: 'post-categories', selected: selectedCategories,
    limit: () => MAX_ACTIVITY_CATEGORIES, allowCustom: true, onChange: syncFormTone,
  });
  syncFormTone();
  container.querySelectorAll('[data-post-starter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.postStarter;
      picker.toggle(cat);
      if (selectedCategories.has(cat) && titleInput && !titleInput.value.trim()) {
        titleInput.placeholder = btn.dataset.starterPlaceholder || 'e.g. A walk by the river';
      }
    });
  });
  const cityInput = container.querySelector('#post-city');
  const spotInput = container.querySelector('#post-spot');
  const maxInput = container.querySelector('#post-max');
  const dateInput = container.querySelector('#post-date');
  const startInput = container.querySelector('#post-start');
  const durationHoursInput = container.querySelector('#post-duration-hours');
  const durationMinutesInput = container.querySelector('#post-duration-minutes');
  const endInput = container.querySelector('#post-end');
  const submitBtn = container.querySelector('#post-submit-btn');
  const options = container.querySelector('#post-options');
  const errorBox = container.querySelector('#post-error');
  const reloadButton = container.querySelector('#post-reload');
  let saving = false;
  let locating = false;
  const pinButton = container.querySelector('#post-pin-location');
  const removePin = container.querySelector('#post-remove-pin');
  const pinError = container.querySelector('#post-pin-error');
  const syncPin = () => {
    pinButton.textContent = meetingPin ? 'Change pin' : 'Choose on map';
    removePin.classList.toggle('hidden', !meetingPin);
    container.querySelector('#post-pin-status').classList.toggle('hidden', !meetingPin);
    spotInput.required = !meetingPin;
  };
  syncPin();
  pinButton.onclick = async () => {
    if (locating) return;
    locating = true; pinButton.disabled = true; removePin.disabled = true; submitBtn.disabled = true;
    pinButton.textContent = 'Opening map…'; pinError.classList.add('hidden');
    try {
      const { chooseMeetingPoint } = await import('./meeting-map.js');
      if (!form.isConnected) return;
      const point = await chooseMeetingPoint({ initialPin: meetingPin, ctx, isCurrent: () => form.isConnected });
      if (point && form.isConnected) meetingPin = point;
    } catch (err) {
      pinError.textContent = err.message || 'Could not open the map. Please try again.';
      pinError.classList.remove('hidden');
    } finally {
      locating = false; pinButton.disabled = false; removePin.disabled = false; submitBtn.disabled = saving; syncPin();
      if (form.isConnected) pinButton.focus({ preventScroll: true });
    }
  };
  removePin.onclick = () => { meetingPin = null; pinError.classList.add('hidden'); syncPin(); };

  const syncDuration = () => {
    const hours = Number(durationHoursInput.value);
    const mins = Number(durationMinutesInput.value);
    const length = hours * 60 + mins;
    const ending = minutes(startInput.value) + length;
    const validLength = Number.isInteger(hours) && hours >= 0 && hours <= 23 && Number.isInteger(mins) && mins >= 0 && mins <= 59 && length > 0;
    const valid = validLength && Number.isFinite(ending) && ending < 1440;
    const error = !validLength ? 'Choose a duration longer than zero.' : !Number.isFinite(ending) ? 'Choose a meetup time.' : 'The activity must end before midnight.';
    durationMinutesInput.setCustomValidity(valid ? '' : error);
    endInput.value = valid ? clock(ending) : '';
    container.querySelector('#post-end-label').textContent = valid ? `Ends at ${endInput.value}` : error;
    container.querySelectorAll('[data-quick-duration]').forEach(button => {
      const selected = Number(button.dataset.quickDuration) === length;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    return valid;
  };
  container.querySelectorAll('[data-quick-duration]').forEach(button => {
    button.onclick = () => {
      const total = Number(button.dataset.quickDuration);
      durationHoursInput.value = String(Math.floor(total / 60));
      durationMinutesInput.value = String(total % 60);
      syncDuration();
    };
  });
  for (const input of [startInput, durationHoursInput, durationMinutesInput]) {
    input.addEventListener('input', syncDuration);
    input.addEventListener('change', syncDuration);
  }
  syncDuration();
  const updateSummary = () => {
    container.querySelector('#post-summary').textContent = `An activity for ${maxInput.value || '2'}, including you.`;
  };
  updateSummary();
  maxInput.addEventListener('input', updateSummary);
  form.addEventListener('invalid', event => { if (options.contains(event.target)) options.open = true; }, true);
  const syncDates = () => container.querySelectorAll('[data-quick-date]').forEach(button => {
    const selected = button.dataset.quickDate === dateInput.value;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  container.querySelectorAll('[data-quick-date]').forEach(button => { button.onclick = () => { dateInput.value = button.dataset.quickDate; syncDates(); }; });
  dateInput.addEventListener('input', syncDates);
  reloadButton.onclick = () => {
    ctx.showModal('<h3 class="modal-title">Reload activity?</h3><p>Your unsaved edits will be replaced by the latest version.</p><div class="row-between"><button type="button" class="btn btn-outline" id="reload-cancel">Keep editing</button><button type="button" class="btn btn-primary" id="reload-confirm">Reload</button></div>');
    document.getElementById('reload-cancel').onclick = ctx.closeModal;
    document.getElementById('reload-confirm').onclick = () => { ctx.closeModal(); ctx.navigate('post', ctx.params); };
  };
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || locating || !syncDuration() || !form.checkValidity()) return;
    const fields = form.elements;
    const people = Number(maxInput.value);
    if (!Number.isInteger(people) || people < 2 || people > 12) { options.open = true; ctx.showToast('Choose between 2 and 12 people, including you.', true); return; }
    const categories = [...selectedCategories];
    if (!categories.length) categories.push('Other');
    const payload = {
      title: fields.title.value, description: fields.description.value,
      category: categories[0], categories, is_phone_call: false,
      city: cityInput.value, meeting_spot: spotInput.value,
      meeting_lat: meetingPin ? meetingPin.lat : null,
      meeting_lng: meetingPin ? meetingPin.lng : null,
      activity_date: dateInput.value, start_time: startInput.value, end_time: endInput.value, max_people: people,
    };
    saving = true; submitBtn.disabled = true;
    submitBtn.textContent = editing ? 'Saving…' : 'Posting…';
    errorBox.classList.add('hidden');
    try {
      const activity = editing ? await store.updateActivity(activityId, payload, expectedUpdatedAt) : await store.createActivity(payload);
      saveLastCity(payload.city);
      if (editing) {
        if (activity.changed !== false) ctx.showToast('Activity updated.');
        ctx.navigate('comments', { activityId, from: ctx.params?.from || 'active' });
      } else {
        Promise.resolve(ctx.onJoined?.()).catch(() => {});
        await ctx.navigate('active', { activityId: activity?.id });
        ctx.showModal(`<div class="stack-md" id="post-shared-dialog">
          <h3 class="modal-title">Activity posted!</h3>
          <p class="compact-copy">Share the invite link in a group chat so people can join in one tap.</p>
          <div class="stack-sm">
            <button type="button" class="btn btn-primary btn-full inline-icon-btn" id="post-share-invite">${SHARE_ICON}<span>Share invite link</span></button>
            <button type="button" class="btn btn-outline btn-full" id="post-share-done">Done</button>
          </div>
        </div>`);
        const shareBtn = document.getElementById('post-share-invite');
        const doneBtn = document.getElementById('post-share-done');
        if (shareBtn) shareBtn.onclick = async () => { await shareActivity(activity, ctx); ctx.closeModal(); };
        if (doneBtn) doneBtn.onclick = () => ctx.closeModal();
      }
    } catch (err) {
      const conflict = String(err.code) === '40001' || /activity changed|conflict/i.test(err.message || '');
      container.querySelector('#post-error-message').textContent = conflict ? 'This activity changed elsewhere. Your edits are still here.' : err.message || `Could not ${editing ? 'save' : 'post'} activity.`;
      reloadButton.classList.toggle('hidden', !conflict);
      errorBox.classList.remove('hidden');
    } finally {
      saving = false; submitBtn.disabled = false;
      submitBtn.textContent = editing ? 'Save changes' : 'Post activity';
    }
  });
}

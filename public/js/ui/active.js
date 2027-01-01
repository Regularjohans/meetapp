import { SAFETY_FLAG_REASONS, escapeHtml, formatFriendlyDate } from '../constants.js';
import { formatDistanceKm, getAreaFilter, userDistanceKm } from '../distance-filter.js';
import { requestLiveGPS, getDemoGPS } from '../safety.js';
import { activityStart, formatStartsSoon, getActivityTimeTile, getFlexibleTimeMode, getMeetupStatusMeta, isUnlimitedGroupSize, partitionMeetups } from '../activity-order.js';
import { store } from '../store.js';
import { getCardToneMeta } from '../categories.js';
import { HELP_REQUEST_TAG, isHelpRequest, getActivityIntentLabels, formatParticipationLabel } from '../activity-intent.js';
import { isCancelledActivity, renderCancellationNotice } from '../activity-cancellation.js';
import { openModerationModal } from './moderation-modal.js';
import { SHARE_ICON, renderActivityConversationLink, renderAvatar, renderOpenInMapsLink, renderAddToCalendarButton, bindAddToCalendarButtons, buildHostAgainParams, renderActivityOwnerActions, bindActivityOwnerActions, shareActivity } from './activity-actions.js';

let refreshTimer = null;
let activeGeneration = 0;
let rendering = false;
let busy = false;
let meetupActionsController = null;
const dismissed = new Set();
const errors = new Map();
const collapsedSections = new Set();

export function cleanupActiveResources() {
  activeGeneration++;
  meetupActionsController?.abort();
  meetupActionsController = null;
  clearInterval(refreshTimer);
  refreshTimer = null;
}

export async function renderActive(container, ctx) {
  const expanded = new Set(Array.from(container.querySelectorAll('details[data-meetup][open], details[data-history-meetup][open]'))
    .map(card => card.dataset.meetup || card.dataset.historyMeetup));
  if (ctx.params?.activityId) expanded.add(ctx.params.activityId);
  cleanupActiveResources();
  const generation = activeGeneration;
  const currentRender = () => generation === activeGeneration;
  const user = await store.getSessionUser();
  if (!currentRender()) return;
  if (!store.isDemoMode() && !user) {
    container.innerHTML = `<h1 class="section-heading">Meetups</h1>
      <div class="card stack-md"><p>Sign in to manage your meetups.</p>
      <button class="btn btn-primary" id="active-signin">Sign In</button></div>`;
    container.querySelector('#active-signin').onclick = () => ctx.requireAuth('active');
    return;
  }
  const [activities, moments] = await Promise.all([store.listActivities(), store.listPublicMoments()]);
  if (!currentRender()) return;
  const { upcoming, history } = partitionMeetups(activities);
  if (ctx.params?.activityId) {
    if (upcoming.some(a => a.id === ctx.params.activityId)) collapsedSections.delete('upcoming');
    if (history.some(a => a.id === ctx.params.activityId)) collapsedSections.delete('past');
  }
  const current = [...upcoming, ...history].filter(a => !isCancelledActivity(a) && ['open', 'active'].includes(a.status) &&
    !['left', 'walked_away'].includes(a.my_participation.status));
  const myPost = a => moments.find(m => m.activity_id === a.id && m.author_id === user.id);
  const canShare = a => !isCancelledActivity(a) && !['left', 'walked_away'].includes(a.my_participation.status) &&
    a.status !== 'ended_early' && !myPost(a) && !dismissed.has(a.id);
  const canShareUpcoming = a => canShare(a) &&
    (Boolean(a.my_participation?.met_confirmed_at) || activityStart(a) <= Date.now());
  container.innerHTML = `<div><h1 class="section-heading">Meetups</h1>
    <p class="section-sub">Your next plans and the people you’ve met.</p></div>
    <details class="meetup-section meetup-section-upcoming" id="upcoming-meetups" ${collapsedSections.has('upcoming') ? '' : 'open'}>
      <summary class="meetup-section-summary" id="upcoming-heading">
        <span class="meetup-section-title-group">
          <span class="meetup-section-dot" aria-hidden="true"></span>
          <span class="meetup-section-title">Upcoming</span>
          <span class="meetup-section-count">${upcoming.length}</span>
        </span>
      </summary>
      <div class="meetup-section-body stack-md">
        ${upcoming.length ? upcoming.map((a, index) => meetupCard(a, user.id, false, expanded.has(a.id) || errors.has(a.id), canShareUpcoming(a), myPost(a), index === 0)).join('') : `<div class="card empty-state stack-md"><p class="compact-copy">No upcoming plans yet.</p><button class="btn btn-primary" id="meetups-explore">Find an activity</button></div>`}
      </div>
    </details>
    <div id="meetup-notices" class="stack-sm"></div>
    <details class="meetup-section meetup-section-past" id="meetup-history" ${collapsedSections.has('past') ? '' : 'open'}>
      <summary class="meetup-section-summary" id="history-heading">
        <span class="meetup-section-title-group">
          <span class="meetup-section-dot" aria-hidden="true"></span>
          <span class="meetup-section-title">Past</span>
          <span class="meetup-section-count">${history.length}</span>
        </span>
      </summary>
      <div class="meetup-section-body stack-md">
        ${history.length ? history.map(a => historyCard(a, user.id, canShare(a), myPost(a), expanded.has(a.id) || errors.has(a.id))).join('') : '<p class="hint compact-copy">Your past meetups will appear here.</p>'}
      </div>
    </details>`;
  bindMeetupPresentation(container);
  const upcomingEl = container.querySelector('#upcoming-meetups');
  upcomingEl?.addEventListener('toggle', () => {
    if (upcomingEl.open) collapsedSections.delete('upcoming');
    else collapsedSections.add('upcoming');
  });
  const historyEl = container.querySelector('#meetup-history');
  historyEl?.addEventListener('toggle', () => {
    if (historyEl.open) collapsedSections.delete('past');
    else collapsedSections.add('past');
  });
  const exploreBtn = container.querySelector('#meetups-explore');
  if (exploreBtn) exploreBtn.onclick = () => ctx.navigate('explore');

  container.querySelectorAll('[data-comments]').forEach(button => {
    button.onclick = () => ctx.navigate('comments', { activityId: button.dataset.comments, from: 'active', focusComments: true });
  });
  container.querySelectorAll('[data-share-meetup]').forEach(button => {
    button.onclick = () => {
      const act = activities.find(item => item.id === button.dataset.shareMeetup);
      if (act) shareActivity(act, ctx);
    };
  });
  container.querySelectorAll('[data-host-again]').forEach(button => {
    button.onclick = () => {
      const act = activities.find(item => item.id === button.dataset.hostAgain);
      if (act) ctx.navigate('post', buildHostAgainParams(act));
    };
  });
  bindAddToCalendarButtons(container, activities, ctx);
  bindActivityOwnerActions(container, activities, user, ctx, { from: 'active' });
  container.querySelectorAll('[data-view-post]').forEach(button => {
    button.onclick = () => ctx.navigate('feed', { postId: button.dataset.viewPost });
  });
  ctx.refreshNotifications?.();

  const perform = (selector, fn, afterRender) => container.querySelectorAll(selector).forEach(button => {
    button.onclick = async () => {
      if (busy) return;
      busy = true; button.disabled = true;
      try { await fn(button); if (currentRender()) { await renderActive(container, ctx); afterRender?.(button); } }
      catch (err) { ctx.showToast(err.message || 'Please try again.', true); button.disabled = false; }
      finally { busy = false; }
    };
  });
  container.querySelectorAll('[data-confirm]').forEach(button => {
    button.onclick = async () => {
      if (busy) return;
      const id = button.dataset.confirm;
      const activity = current.find(a => a.id === id);
      const errorBox = button.closest('[data-meetup]').querySelector('[data-checkin-error]');
      const idleLabel = activity.my_participation.checked_in_at ? 'Check in again' : "We've met";
      let saved = false;
      busy = true; button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      errors.delete(id); errorBox.textContent = ''; errorBox.classList.add('hidden');
      button.textContent = 'Checking location…';
      try {
        const gps = await requestLiveGPS();
        if (!currentRender()) return;
        const result = await store.submitCheckIn(id, gps);
        saved = true;
        errors.delete(id);
        if (currentRender()) {
          ctx.showToast(result?.confirmed ? 'Meetup confirmed together.' : 'Your confirmation is saved. Waiting for the other person.');
          button.textContent = 'Updating meetup…';
          await renderActive(container, ctx);
        }
      } catch (err) {
        if (button.isConnected) {
          const message = saved ? 'Your confirmation is saved. Refresh the meetup to see its status.'
            : err.recovery || err.message || 'Could not get your current location. Check permissions and try again.';
          errors.set(id, message);
          errorBox.textContent = message;
          errorBox.classList.remove('hidden');
          if (saved) button.onclick = () => { errors.delete(id); ctx.navigate('active'); };
        }
      } finally {
        busy = false;
        if (button.isConnected) {
          button.disabled = false;
          button.removeAttribute('aria-busy');
          button.textContent = errors.has(id) ? saved ? 'Refresh meetup' : 'Try again' : saved ? 'Check in again' : idleLabel;
        }
      }
    };
  });
  if (store.isDemoMode()) {
    perform('[data-demo-confirm]', async button => {
      const a = current.find(a => a.id === button.dataset.demoConfirm);
      await store.submitCheckIn(a.id, getDemoGPS(a.city));
      errors.delete(a.id);
    });
    perform('[data-demo-partner]', button => store.simulatePartnerCheckIn(button.dataset.demoPartner));
  }
  perform('[data-complete]', async button => {
    collapsedSections.delete('past');
    await store.completeActivity(button.dataset.complete);
    ctx.showToast('Meetup completed.');
  }, button => {
    const card = [...container.querySelectorAll('[data-history-meetup]')].find(item => item.dataset.historyMeetup === button.dataset.complete);
    const prompt = card?.querySelector('[data-share-prompt]');
    if (prompt) prompt.open = true;
    card?.scrollIntoView({ block: 'start' });
  });
  perform('[data-leave]', async button => {
    const activity = activities.find(item => item.id === button.dataset.leave);
    await store.leaveActivity(button.dataset.leave);
    ctx.showToast(isHelpRequest(activity) ? 'You cancelled your help.' : 'You left the meetup.');
  });
  perform('[data-refresh]', async () => {});
  container.querySelectorAll('[data-end]').forEach(button => {
    button.onclick = () => {
      ctx.showModal(`<h3 class="modal-title">End meetup?</h3><p>You can leave at any time. This ends the session for everyone.</p>
        <div class="row-between"><button class="btn btn-outline" id="end-cancel">Cancel</button>
        <button class="btn btn-primary" id="end-confirm">End Meetup</button></div>`);
      document.getElementById('end-cancel').onclick = ctx.closeModal;
      document.getElementById('end-confirm').onclick = async () => {
        busy = true;
        const confirm = document.getElementById('end-confirm'); confirm.disabled = true;
        try { await store.walkAwayActivity(button.dataset.end); ctx.closeModal(); if (currentRender()) await renderActive(container, ctx); }
        catch (err) { ctx.showToast(err.message, true); confirm.disabled = false; }
        finally { busy = false; }
      };
    };
  });
  container.querySelectorAll('[data-report]').forEach(button => {
    button.onclick = () => {
      const activity = current.find(a => a.id === button.dataset.report);
      ctx.showModal(`<h3 class="modal-title">Report a Safety Issue</h3>
        <p class="hint">Describe what happened. This is not an emergency service.</p>
        <form id="safety-report" class="stack-md">
        <label>Reason<select name="reason" class="select">${SAFETY_FLAG_REASONS.map(r => `<option>${escapeHtml(r)}</option>`).join('')}</select></label>
        <label>Details<textarea name="details" class="textarea" maxlength="500"></textarea></label>
        <label><input type="checkbox" name="end_session" /> End this meetup</label>
        <div class="row-between"><button type="button" class="btn btn-outline" id="report-cancel">Cancel</button>
        <button class="btn btn-danger" type="submit">Submit Report</button></div></form>`);
      document.getElementById('report-cancel').onclick = ctx.closeModal;
      document.getElementById('safety-report').onsubmit = async e => {
        e.preventDefault(); busy = true;
        const form = e.target, submit = form.querySelector('button[type="submit"]'); submit.disabled = true;
        try {
          await store.flagSafetyIssue(activity.id, { reason: form.reason.value, details: form.details.value, endSession: form.end_session.checked });
          ctx.closeModal(); ctx.showToast('Report sent for review.'); if (currentRender()) await renderActive(container, ctx);
        } catch (err) { ctx.showToast(err.message, true); submit.disabled = false; }
        finally { busy = false; }
      };
    };
  });
  container.querySelectorAll('[data-block]').forEach(button => {
    button.onclick = () => {
      const a = current.find(a => a.id === button.dataset.activity);
      const person = a.participants.find(p => p.user_id === button.dataset.block);
      openModerationModal(ctx, { targetType: 'user', targetId: person.user_id,
        targetLabel: 'participant', authorId: person.user_id, authorName: person.display_name,
        onBlock: () => store.walkAwayActivity(a.id),
        onDone: () => renderActive(container, ctx) });
    };
  });
  container.querySelectorAll('[data-skip]').forEach(button => {
    button.onclick = () => { dismissed.add(button.dataset.skip); renderActive(container, ctx); };
  });
  container.querySelectorAll('[data-share-form]').forEach(form => {
    form.onsubmit = async e => {
      e.preventDefault(); busy = true;
      const button = form.querySelector('button[type="submit"]'); button.disabled = true;
      try {
        const post = await store.createPublicMoment(form.dataset.shareForm, { reflection: form.reflection.value });
        ctx.showToast('Post published!'); ctx.navigate('feed', { postId: post.id });
      } catch (err) { ctx.showToast(err.message, true); button.disabled = false; }
      finally { busy = false; }
    };
  });
  if (current.length) refreshTimer = setInterval(async () => {
    if (rendering || busy || document.getElementById('modal-backdrop') ||
      container.querySelector('[data-meetup][open], [data-history-meetup][open]') ||
      container.querySelector('[data-checkin-error]:not(.hidden)') ||
      Array.from(container.querySelectorAll('[data-share-form] textarea')).some(input => input.value.trim()) ||
      document.hidden || !container.querySelector('[data-refresh]')) return;
    rendering = true;
    try { await renderActive(container, ctx); } catch { /* Manual refresh remains available. */ }
    finally { rendering = false; }
  }, 10000);
}

function bindMeetupPresentation(container) {
  meetupActionsController = new AbortController();
  const { signal } = meetupActionsController;
  const menus = [...container.querySelectorAll('.meetup-options')];
  const closeMenu = (menu, restoreFocus = false) => {
    menu.open = false;
    if (restoreFocus) menu.querySelector('summary').focus({ preventScroll: true });
  };
  // Keep one conversation button and its unread badge in the useful position.
  container.querySelectorAll('[data-meetup-conversation]').forEach(wrapper => {
    const card = wrapper.querySelector('details.compact-card');
    const link = wrapper.querySelector('[data-comments]');
    const slot = wrapper.querySelector('[data-meetup-conversation-slot]');
    const positionComments = () => {
      const destination = card.open ? slot : wrapper;
      if (link.parentElement !== destination) destination.append(link);
      if (!card.open) card.querySelectorAll('.meetup-options').forEach(menu => closeMenu(menu));
    };
    card.addEventListener('toggle', positionComments, { signal });
    positionComments();
  });
  menus.forEach(menu => {
    menu.addEventListener('toggle', () => {
      if (menu.open) menus.filter(other => other !== menu).forEach(other => closeMenu(other));
    }, { signal });
    // Close before the existing action handler opens a modal or navigates.
    menu.addEventListener('click', event => {
      if (event.target.closest('button')) closeMenu(menu, true);
    }, { capture: true, signal });
  });
  document.addEventListener('click', event => {
    menus.filter(menu => menu.open && !menu.contains(event.target)).forEach(menu => closeMenu(menu));
  }, { signal });
  document.addEventListener('keydown', event => {
    const menu = menus.find(item => item.open);
    if (event.key !== 'Escape' || !menu) return;
    event.preventDefault();
    event.stopPropagation();
    closeMenu(menu, true);
  }, { capture: true, signal });
}

function meetupCard(a, uid, past = false, expanded = false, canShare = false, post = null, isNextUp = false) {
  const mine = a.my_participation;
  const intent = getActivityIntentLabels(a);
  const confirmed = Boolean(mine.met_confirmed_at);
  const activePeople = (a.participants || [])
    .filter(p => !['left', 'walked_away'].includes(p.status))
    .sort((x, y) => Number(y.user_id === a.creator_id) - Number(x.user_id === a.creator_id));
  const others = activePeople.filter(p => p.user_id !== uid);
  const { label: meetupStatusLabel, tone: statusTone } = getMeetupStatusMeta({
    past,
    confirmed,
    checkedIn: Boolean(mine.checked_in_at),
    hasOthers: others.length > 0,
  });
  const statusLabel = intent.isHelp && !others.length && !confirmed && !mine.checked_in_at
    ? (past ? 'Ended · No helpers joined' : 'Waiting for help')
    : meetupStatusLabel;
  const flexMode = getFlexibleTimeMode(a);
  const tile = getActivityTimeTile(a);
  const startsSoon = !past && !flexMode ? (activityStart(a) <= Date.now() ? 'Happening now' : formatStartsSoon(a)) : '';
  const dateLabel = flexMode === 'today' ? 'Any time today' : flexMode === 'weekend' ? 'Any time this weekend' : flexMode === 'week' ? 'Any time this week' : flexMode === 'month' ? 'Any time this month' : flexMode === 'day' ? `Any time · ${formatFriendlyDate(a.activity_date)}` : formatFriendlyDate(a.activity_date);
  const place = [a.meeting_spot, a.city].filter(Boolean).join(' · ');
  const distKm = !past ? userDistanceKm(a, getAreaFilter()) : null;
  const distLabel = distKm != null ? formatDistanceKm(distKm) : '';
  const placeWithDist = [place, distLabel ? `${distLabel} away` : ''].filter(Boolean).join(' · ');
  const next = past
    ? confirmed
      ? 'This meetup has ended. Tap Complete meetup when you’re done, or share an experience.'
      : others.length
        ? (intent.isHelp ? 'This request has ended. You can still confirm you met, comment, or ask again.' : 'This activity has ended. You can still confirm you met, comment, or host it again.')
        : (intent.isHelp ? 'This request ended with no helpers. Try another time below.' : 'This activity ended with no other participants. Try another time below.')
    : confirmed
      ? 'Enjoy your time together. Tap complete when you’re done.'
      : !others.length
        ? (intent.isHelp ? 'Your request is in Activities. Check back here for anyone who can help.' : 'Your activity is in Activities. Check back here for anyone who joins.')
        : mine.checked_in_at
          ? 'Your check-in is saved. The other person needs to confirm within 10 minutes.'
          : 'When you’re together, tap “We’ve met” to confirm.';
  const showCheckIn = !confirmed && others.length > 0;
  const showComplete = a.status === 'active' && confirmed;
  const links = [renderOpenInMapsLink(a)].filter(Boolean);
  const spotRow = placeWithDist || links.length
    ? `<div class="card-spot-row">${placeWithDist ? `<p class="card-meta compact-copy">${escapeHtml(placeWithDist)}</p>` : '<span></span>'}${links.length ? `<div class="inline-action-links">${links.join('')}</div>` : ''}</div>`
    : '';
  const joinedHeading = intent.isHelp ? formatParticipationLabel(a, { count: activePeople.length, showNeeded: false }) : (!isUnlimitedGroupSize(a.max_people) ? `${activePeople.length}/${a.max_people} joined` : `${activePeople.length} going`);
  const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta(a);
  return `<article class="conversation-card" data-meetup-conversation><details class="card compact-card card-tone-${primaryTone}${isNextUp && !past ? ' meetup-next-up' : ''}" data-meetup="${escapeHtml(a.id)}" data-stripe-count="${stripeTones.length}" style="${stripeStyle}" ${past ? `data-history-meetup="${escapeHtml(a.id)}"` : ''} ${expanded ? 'open' : ''}>
    <summary class="booking-card">
      <div class="booking-time tone-${primaryTone}${tile.isFlexible ? ' is-flexible' : ''}">
        <span class="booking-time-start">${escapeHtml(tile.top)}</span>
        <span class="booking-time-end">${escapeHtml(tile.bottom)}</span>
      </div>
      <div class="booking-body">
        ${isNextUp && !past ? `<div class="meetup-badges-row"><span class="meetup-next-badge">Next up</span>${startsSoon ? `<span class="starts-soon-badge">${escapeHtml(startsSoon)}</span>` : ''}</div>` : ''}
        <div class="booking-title">${escapeHtml(a.title)}</div>
        <div class="booking-spot">${escapeHtml(dateLabel)}${place ? ` · ${escapeHtml(place)}` : ''}${distLabel ? ` · <span class="booking-dist">${escapeHtml(distLabel)}</span>` : ''}</div>
        <div class="meetup-badges-row">
          ${intent.isHelp ? `<span class="pill pill-xs tone-pink">${HELP_REQUEST_TAG}</span>` : ''}
          <span class="pill pill-xs ${statusTone}">${statusLabel}</span>
          ${!isNextUp && startsSoon ? `<span class="starts-soon-badge">${escapeHtml(startsSoon)}</span>` : ''}
          <span class="meetup-updates-badge hidden" data-comment-badge="${escapeHtml(a.id)}"></span>
        </div>
      </div>
    </summary>
    <div class="compact-card-body stack-sm">
    ${spotRow}
    ${a.description ? `<div class="meetup-instructions"><span class="meetup-instructions-label">Meeting details</span><p class="card-description">${escapeHtml(a.description)}</p></div>` : ''}
    ${tile.isFlexible ? '<p class="flex-time-hint">Flexible time — agree on the exact time in comments.</p>' : ''}
    ${activePeople.length ? `<div class="card-joined-block">
      <div class="card-joined-heading">${escapeHtml(joinedHeading)}</div>
      <div class="card-joined-list">
        ${activePeople.map(p => `<div class="row-wrap meetup-participant">
          <span class="joined-person-chip">${renderAvatar(p.display_name || 'Participant', 'xs')}<span class="joined-person-name">${escapeHtml(p.display_name || 'Participant')}${p.user_id === uid ? ' (You)' : ''}</span>${p.user_id === a.creator_id ? `<span class="joined-host-tag">${intent.hostRole}</span>` : ''}${p.met_confirmed_at ? '<span class="meetup-confirmed-tick" aria-label="Confirmed">✓</span>' : p.checked_in_at ? '<span class="hint compact-copy">Checked in</span>' : ''}</span>
          ${p.user_id !== uid ? `<button type="button" class="btn-link" data-block="${escapeHtml(p.user_id)}" data-activity="${escapeHtml(a.id)}" aria-label="Report or block ${escapeHtml(p.display_name || 'participant')}">Report / Block</button>` : ''}
        </div>`).join('')}
      </div>
    </div>` : ''}
    <div data-meetup-conversation-slot></div>
    <div class="${showCheckIn || showComplete ? 'meetup-checkin-panel ' : ''}stack-sm">
      <p class="meetup-next">${next}</p>
      <div class="row-wrap meetup-confirmation-actions">
        ${showCheckIn ? `<button class="btn ${mine.checked_in_at ? 'btn-outline' : 'btn-primary'}" data-confirm="${escapeHtml(a.id)}">${errors.has(a.id) ? 'Try again' : mine.checked_in_at ? 'Check in again' : "We've met"}</button>` : ''}
        ${showComplete ? `<button class="btn btn-primary" data-complete="${escapeHtml(a.id)}">Complete meetup</button>` : ''}
        <button type="button" class="btn btn-outline btn-sm" data-refresh="${escapeHtml(a.id)}">Refresh meetup</button>
      </div>
      ${showCheckIn ? `
        <p class="card-danger compact-copy ${errors.has(a.id) ? '' : 'hidden'}" data-checkin-error="${escapeHtml(a.id)}" role="alert">${escapeHtml(errors.get(a.id) || '')}</p>
        <p class="hint compact-copy">Checks you’re nearby once · stays private. <a class="meetup-location-privacy" href="./legal/privacy.html#meetup-location" target="_blank" rel="noopener noreferrer">Location privacy</a></p>
        ${store.isDemoMode() ? `<button class="btn btn-outline btn-sm" data-demo-confirm="${escapeHtml(a.id)}">Simulate My Location (Demo)</button><button class="btn btn-outline btn-sm" data-demo-partner="${escapeHtml(a.id)}">Simulate Partner Confirmation (Demo)</button>` : ''}` : ''}
    </div>
    ${canShare ? shareCard(a) : ''}
    ${post ? `<button type="button" class="btn btn-outline btn-sm" data-view-post="${escapeHtml(post.id)}">View your post</button>` : ''}
    ${past ? `<div class="host-again-nudge"><span>${intent.isHelp ? 'Need a hand again?' : 'Ready for round two?'}</span><button type="button" class="btn-link host-again-link" data-host-again="${escapeHtml(a.id)}">${intent.isHelp ? 'Ask again →' : 'Run it again →'}</button></div>` : ''}
    ${renderMeetupOptions(a, uid, { past })}
    <button type="button" class="btn-link meetup-report-action" data-report="${escapeHtml(a.id)}">Report a safety issue</button>
    </div>
  </details>${renderActivityConversationLink(a)}</article>`;
}

function historyCard(a, uid, canShare, post, expanded) {
  const cancelled = isCancelledActivity(a);
  canShare = canShare && !cancelled;
  const left = ['left', 'walked_away'].includes(a.my_participation.status);
  const intent = getActivityIntentLabels(a);
  const manageable = !cancelled && ['open', 'active'].includes(a.status) && !left;
  if (manageable) return meetupCard(a, uid, true, expanded, canShare, post);
  const label = cancelled ? 'Cancelled' : a.status === 'completed' ? 'Completed' : a.status === 'ended_early' ? 'Ended early' : left ? (intent.isHelp ? 'Help cancelled' : 'Left') : 'Past';
  const flexMode = getFlexibleTimeMode(a);
  const tile = getActivityTimeTile(a);
  const dateLabel = flexMode === 'today' ? 'Any time today' : flexMode === 'weekend' ? 'Any time this weekend' : flexMode === 'week' ? 'Any time this week' : flexMode === 'month' ? 'Any time this month' : flexMode === 'day' ? `Any time · ${formatFriendlyDate(a.activity_date)}` : formatFriendlyDate(a.activity_date);
  const place = [a.meeting_spot, a.city].filter(Boolean).join(' · ');
  const mapLink = renderOpenInMapsLink(a);
  const spotRow = mapLink
    ? `<div class="card-spot-row">${place ? `<p class="card-meta compact-copy">${escapeHtml(place)}</p>` : '<span></span>'}<div class="inline-action-links">${mapLink}</div></div>`
    : '';
  const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta(a);
  return `<article class="conversation-card" data-meetup-conversation><details class="card compact-card history-entry card-tone-${primaryTone}" data-history-meetup="${escapeHtml(a.id)}" data-stripe-count="${stripeTones.length}" style="${stripeStyle}" ${expanded ? 'open' : ''}>
    <summary class="booking-card">
      <div class="booking-time tone-${primaryTone}${tile.isFlexible ? ' is-flexible' : ''}">
        <span class="booking-time-start">${escapeHtml(tile.top)}</span>
        <span class="booking-time-end">${escapeHtml(tile.bottom)}</span>
      </div>
      <div class="booking-body">
        <div class="booking-title">${escapeHtml(a.title)}</div>
        <div class="booking-spot">${escapeHtml(dateLabel)}${place ? ` · ${escapeHtml(place)}` : ''}</div>
        <div class="meetup-badges-row">
          ${intent.isHelp ? `<span class="pill pill-xs tone-pink">${HELP_REQUEST_TAG}</span>` : ''}
          <span class="pill pill-xs pill-neutral">${label}${canShare ? ' · Share an experience' : ''}</span>
          <span class="meetup-updates-badge hidden" data-comment-badge="${escapeHtml(a.id)}"></span>
        </div>
      </div>
    </summary>
    <div class="compact-card-body stack-sm">
    ${renderCancellationNotice(a)}
    ${spotRow}
    ${a.description ? `<p class="card-description">${escapeHtml(a.description)}</p>` : ''}
    <div data-meetup-conversation-slot></div>
    ${renderMeetupOptions(a, uid, { history: true })}
    ${canShare ? shareCard(a) : ''}
    ${post ? `<button type="button" class="btn btn-outline btn-sm" data-view-post="${escapeHtml(post.id)}">View your post</button>` : ''}
    ${!cancelled || a.creator_id === uid ? `<div class="host-again-nudge"><span>${cancelled ? 'Try another time?' : intent.isHelp ? 'Need a hand again?' : 'Had a good time?'}</span><button type="button" class="btn-link host-again-link" data-host-again="${escapeHtml(a.id)}">${cancelled ? 'Plan it again →' : intent.isHelp ? 'Ask again →' : 'Run it again →'}</button></div>` : ''}
    </div>
  </details>${renderActivityConversationLink(a)}</article>`;
}

function shareCard(a) {
  return `<details class="disclosure experience-share" data-share-prompt="${escapeHtml(a.id)}"><summary class="btn btn-outline btn-full">Share an experience</summary>
    <div class="stack-md disclosure-body">
      <form data-share-form="${escapeHtml(a.id)}" class="stack-sm">
        <label for="story-${escapeHtml(a.id)}">Your experience</label>
        <textarea class="textarea" id="story-${escapeHtml(a.id)}" name="reflection" maxlength="1000" required placeholder="Tell others what you did — what happened, and did you have fun?"></textarea>
        <button type="submit" class="btn btn-primary">Post experience</button>
        <button type="button" class="btn btn-outline" data-skip="${escapeHtml(a.id)}">Not now</button>
      </form>
    </div></details>`;
}

function renderMeetupOptions(a, uid, { past = false, history = false } = {}) {
  const intent = getActivityIntentLabels(a);
  const isHost = a.creator_id === uid;
  const leave = history ? '' : a.status === 'open'
    ? (isHost ? '' : `<button type="button" class="btn-link" data-leave="${escapeHtml(a.id)}">${intent.isHelp ? intent.leave : 'Leave meetup'}</button>`)
    : `<button type="button" class="btn-link" data-end="${escapeHtml(a.id)}">End meetup early</button>`;
  const actions = [
    !past && !history ? `<button type="button" class="btn-link inline-icon-btn" data-share-meetup="${escapeHtml(a.id)}">${SHARE_ICON}<span>Share invite</span></button>` : '',
    !past && !history ? renderAddToCalendarButton(a) : '',
    renderActivityOwnerActions(a, uid), leave,
  ].filter(Boolean).join('');
  if (!actions) return '';
  return `<details class="meetup-options">
    <summary aria-label="Options for ${escapeHtml(a.title)}"><span aria-hidden="true">⋯</span> Options</summary>
    <div class="meetup-options-list">${actions}</div>
  </details>`;
}

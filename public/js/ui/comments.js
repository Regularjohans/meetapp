import { escapeHtml, formatFriendlyDate, uuid } from '../constants.js';
import { activityStart, formatGroupCapacityLabel, formatStartsSoon, getActivityPracticalMeta, getActivityTimeTile, getFlexibleTimeMode, groupCommentThreads, isCurrentActivity, isUnlimitedGroupSize } from '../activity-order.js';
import { DEFAULT_DOCUMENT_META, applyDocumentMeta, buildActivityPreviewMeta, buildActivityUrl } from '../activity-links.js';
import { formatDistanceKm, getAreaFilter, userDistanceKm } from '../distance-filter.js';
import { store } from '../store.js';
import { getCardToneMeta, getCategoryTone } from '../categories.js';
import { HELP_REQUEST_TAG, isHelpRequest, visibleActivityCategories, getActivityIntentLabels, formatParticipationLabel } from '../activity-intent.js';
import { isCancelledActivity, renderCancellationNotice } from '../activity-cancellation.js';
import { renderActivityLike, bindActivityLike, getLikeHeartColor } from './activity-likes.js';
import { openModerationModal } from './moderation-modal.js';
import { SHARE_ICON, renderAvatar, renderMeetingPlaceLink, renderAddToCalendarButton, bindAddToCalendarButtons, renderActivityOwnerActions, bindActivityOwnerActions, shareActivity } from './activity-actions.js';

const PAGE_SIZE = 50;
const MAX_BODY = 2000;
const BACK_ICON = '<svg class="back-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></svg>';
const MORE_ICON = '<svg class="icon-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
const ARROW_DOWN_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>';
const HEART_ICON = '<svg class="comment-heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>';
const drafts = new Map();
const pendingSends = new Map();
const pendingEdits = new Map();
let cleanup = null;
let generation = 0;

export function cleanupCommentsResources() {
  generation += 1;
  cleanup?.();
  cleanup = null;
}

function sortComments(rows) {
  return rows.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || '') || a.id.localeCompare(b.id));
}

function commentTime(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '';
}

export async function renderComments(container, ctx, { inline = false, activity: initialActivity = null } = {}) {
  cleanupCommentsResources();
  const version = generation;
  const current = () => version === generation && container.isConnected;
  const activityId = initialActivity?.id || ctx.params?.activityId;
  const returnTab = ['active', 'calendar'].includes(ctx.params?.from) ? ctx.params.from : 'explore';
  const backLabel = returnTab === 'active' ? 'Meetups' : returnTab === 'calendar' ? 'Calendar' : 'Activities';
  const [activities, user] = await Promise.all([inline && initialActivity ? [initialActivity] : store.listActivities(), store.getSessionUser()]);
  if (!current()) return;
  let activity = activities.find(a => a.id === activityId);
  if (!activity) {
    if (!inline) applyDocumentMeta(DEFAULT_DOCUMENT_META);
    if (inline) { container.innerHTML = '<p class="hint compact-copy">This activity is no longer available.</p>'; return; }
    container.innerHTML = `<button type="button" class="back-btn" id="comments-back">${BACK_ICON}<span>${backLabel}</span></button>
      <div class="card"><p>This activity is no longer available.</p></div>`;
    container.querySelector('#comments-back').onclick = () => ctx.navigate(returnTab);
    return;
  }

  let rows = [];
  let oldest = null;
  let hasEarlier = false;
  let busy = false;
  let refreshing = false;
  let queuedRefresh = false;
  let editing = null;
  let editDraft = '';
  let replyingTo = null;
  let muted = false;
  let initialLoaded = false;
  let unsubscribe = () => {};
  let lastActivityRead = '';
  let markingActivity = false;
  let engagementThrough = '';
  let lastEngagementRead = '';
  let markingEngagement = false;
  let discoveryThrough = '';
  let lastDiscoveryRead = '';
  let markingDiscovery = false;
  let firstCommentPrompted = false;
  const draftKey = `${user?.id || 'guest'}:${activityId}`;
  const savedDraft = drafts.get(draftKey);
  let draft = savedDraft ? { body: savedDraft.body, clientId: savedDraft.clientId } : { body: '', clientId: uuid() };
  replyingTo = savedDraft?.replyingTo || null;
  editing = savedDraft?.editing || null;
  editDraft = savedDraft?.editDraft || '';
  if (editing) rows = savedDraft?.loadedRows || [];
  const saveDraft = () => drafts.set(draftKey, {
    ...draft, replyingTo, editing, editDraft, loadedRows: editing ? [...rows] : [],
  });
  const joined = () => activity.my_participation && !['left', 'walked_away'].includes(activity.my_participation.status);

  container.innerHTML = `
    ${inline ? '' : `<button type="button" class="back-btn" id="comments-back">${BACK_ICON}<span>${backLabel}</span></button>
    <section id="comments-activity" class="card stack-md"></section>`}
    <section class="activity-conversation${inline ? ' activity-conversation-inline' : ''} stack-md" aria-labelledby="comments-heading">
    <header class="conversation-heading stack-xs">
      <div class="row-between"><h2 class="${inline ? 'sr-only' : 'section-heading'}" id="comments-heading">Comments</h2><button type="button" id="comments-latest" class="btn-link inline-icon-btn hidden"><span>New comments</span>${ARROW_DOWN_ICON}</button></div>
      ${inline ? '' : '<button type="button" class="conversation-plan-title" id="comments-plan-title"></button>'}
    </header>
    ${user ? `
      <button type="button" class="btn btn-outline btn-sm hidden" id="comments-earlier">Earlier comments</button>
      <div id="comments-list" class="stack-md" aria-busy="true"><p class="hint">Loading comments…</p></div>
      <div class="stack-sm hidden" id="comments-load-error"><p class="hint comments-error" id="comments-load-message"></p><button type="button" id="comments-retry" class="btn btn-outline btn-sm">Try again</button></div>
      <form id="comment-form" class="card stack-sm comment-composer">
        <div id="comment-reply-bar" class="comment-reply-bar${replyingTo ? '' : ' hidden'}"><span id="comment-reply-label">${replyingTo ? `Replying to ${escapeHtml(replyingTo.displayName)}` : ''}</span><button type="button" id="comment-reply-cancel" class="btn-link" aria-label="Cancel reply">Cancel</button></div>
        <label class="sr-only" for="comment-body">Add a comment</label>
        <div class="comment-composer-row">
          <textarea id="comment-body" class="textarea" name="body" maxlength="${MAX_BODY}" required rows="1" placeholder="${isCancelledActivity(activity) ? 'Add a comment…' : isHelpRequest(activity) ? 'Ask a question or share how you can help…' : 'Say hi, ask a question, or update the group…'}">${escapeHtml(draft.body)}</textarea>
          <button type="submit" class="btn btn-primary btn-sm comment-send-btn" id="comment-send">Send</button>
        </div>
        <p id="comment-send-error" class="hint comments-error hidden" role="alert"></p>
      </form>` : `
      <div class="card stack-md"><p class="compact-copy">Sign in to read and add comments.</p><button type="button" id="comments-signin" class="btn btn-primary">Continue with Google or Apple</button></div>`}
    </section>
  `;
  const backButton = container.querySelector('#comments-back');
  if (backButton) backButton.onclick = () => ctx.navigate(returnTab);
  const signIn = () => ctx.requireAuth('comments', { activityId, from: returnTab, focusComments: Boolean(ctx.params?.focusComments) });
  const signInButton = container.querySelector('#comments-signin');
  if (signInButton) signInButton.onclick = signIn;
  const planTitle = container.querySelector('#comments-plan-title');
  if (planTitle) planTitle.onclick = () => {
    const plan = container.querySelector('#comments-activity');
    plan.scrollIntoView({ block: 'start', behavior: 'smooth' });
    plan.setAttribute('tabindex', '-1');
    plan.focus({ preventScroll: true });
  };
  const syncConversationTop = () => !inline && container.querySelector('.activity-conversation')?.style.setProperty(
    '--conversation-top', `${document.querySelector('.app-header')?.getBoundingClientRect().height || 72}px`);
  syncConversationTop();

  function renderActivity() {
    if (!current() || inline) return;
    applyDocumentMeta(buildActivityPreviewMeta(activity, {
      formatFriendly: formatFriendlyDate,
      url: buildActivityUrl(activity.id, window.location),
    }));
    planTitle.textContent = activity.title;
    planTitle.setAttribute('aria-label', `View plan: ${activity.title}`);
    const place = [activity.meeting_spot, activity.city].filter(Boolean).join(' · ');
    const flexMode = getFlexibleTimeMode(activity);
    const tile = getActivityTimeTile(activity);
    const isHost = Boolean(user && activity.creator_id === user.id);
    const cancelled = isCancelledActivity(activity);
    const intent = getActivityIntentLabels(activity);
    const isJoined = Boolean(joined());
    const currentActivity = !cancelled && isCurrentActivity(activity);
    const canJoin = currentActivity && !isJoined && !(intent.isHelp && isHost);
    const unlimited = isUnlimitedGroupSize(activity.max_people);
    const full = !unlimited && activity.participant_count >= activity.max_people;
    const spotsLeft = unlimited ? Infinity : Math.max(0, (activity.max_people || 0) - (activity.participant_count || 0));
    const joinedCountText = cancelled ? `${activity.participant_count} participants` : intent.isHelp ? formatParticipationLabel(activity, { showNeeded: false }) : (unlimited ? `${activity.participant_count} going` : `${activity.participant_count}/${activity.max_people} joined`);
    const capacityLabel = intent.isHelp ? formatParticipationLabel(activity) : formatGroupCapacityLabel({ count: activity.participant_count, max: activity.max_people });
    const startsSoon = currentActivity && !flexMode ? (activityStart(activity) <= Date.now() ? 'Happening now' : formatStartsSoon(activity)) : '';
    const dateSubLine = cancelled ? formatFriendlyDate(activity.activity_date) : flexMode === 'today'
      ? 'Any time today · settle time in comments'
      : flexMode === 'weekend'
        ? 'Any time this weekend · settle time in comments'
        : flexMode === 'week'
          ? 'Any time this week · settle time in comments'
          : flexMode === 'month'
            ? 'Any time this month · settle time in comments'
            : flexMode === 'day'
              ? `Any time · ${formatFriendlyDate(activity.activity_date)} · settle time in comments`
              : formatFriendlyDate(activity.activity_date);
    const statusPill = cancelled ? '<span class="pill pill-xs pill-neutral">Cancelled</span>' : isHost
      ? `<span class="card-status-pill card-status-hosting">${intent.isHelp ? intent.hostRole : 'Hosting'}</span>`
      : isJoined
        ? `<span class="card-status-pill card-status-joined"><span aria-hidden="true">✓</span> ${intent.joined}</span>`
        : !currentActivity
          ? '<span class="pill pill-xs pill-neutral">Ended</span>'
          : full
            ? `<span class="card-status-pill card-status-full">${escapeHtml(capacityLabel)}</span>`
            : spotsLeft === 1
              ? `<span class="card-status-pill spots-urgent-pill"><span class="spots-urgent-dot" aria-hidden="true"></span>${escapeHtml(capacityLabel)}</span>`
              : `<span class="hint card-spots-open">${escapeHtml(capacityLabel)}</span>`;
    const activePeople = (activity.participants || [])
      .filter(p => !['left', 'walked_away'].includes(p.status))
      .sort((x, y) => Number(y.user_id === activity.creator_id) - Number(x.user_id === activity.creator_id));
    const links = [currentActivity ? renderAddToCalendarButton(activity) : ''].filter(Boolean);
    const distKm = userDistanceKm(activity, getAreaFilter());
    const distLabel = distKm != null ? formatDistanceKm(distKm) : '';
    const spotLine = [place, distLabel ? `${distLabel} away` : ''].filter(Boolean).join(' · ');
    const spotRow = spotLine || links.length
      ? `<div class="card-spot-row">${spotLine ? `<p class="card-meta compact-copy">${renderMeetingPlaceLink(activity)}${distLabel ? ` · ${escapeHtml(distLabel)} away` : ''}</p>` : '<span></span>'}${links.length ? `<div class="inline-action-links">${links.join('')}</div>` : ''}</div>`
      : '';
    const cats = visibleActivityCategories(activity);
    const practical = getActivityPracticalMeta(cats);
    const detailFacts = practical.summaryParts.join(' · ');
    const activityCard = container.querySelector('#comments-activity');
    const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta(activity);
    activityCard.className = `card stack-md card-tone-${primaryTone}`;
    activityCard.dataset.stripeCount = String(stripeTones.length);
    activityCard.setAttribute('style', stripeStyle);
    activityCard.innerHTML = `
      <div class="activity-detail-hero">
        <div class="booking-time tone-${primaryTone}${tile.isFlexible ? ' is-flexible' : ''}">
          <span class="booking-time-start">${escapeHtml(tile.top)}</span>
          <span class="booking-time-end">${escapeHtml(tile.bottom)}</span>
        </div>
        <div class="activity-detail-head-copy">
          <div class="meetup-badges-row">${intent.isHelp ? `<span class="pill pill-xs tone-pink">${HELP_REQUEST_TAG}</span>` : ''}${statusPill}${startsSoon ? `<span class="starts-soon-badge">${escapeHtml(startsSoon)}</span>` : ''}</div>
          <h1 class="activity-detail-title">${escapeHtml(activity.title)}</h1>
          <p class="card-meta compact-copy">${escapeHtml(dateSubLine)}</p>
        </div>
        ${user ? `<details class="comment-menu"><summary aria-label="Activity options">${MORE_ICON}</summary>
          <div class="comment-actions">
            <button type="button" class="btn-link" id="comments-mute">${muted ? 'Unmute notifications' : 'Mute notifications'}</button>
            ${!cancelled && isJoined && !(intent.isHelp && isHost) ? `<button type="button" class="btn-link" id="comments-leave">${intent.leave}</button>` : ''}
          </div></details>` : '<span></span>'}
      </div>
      ${renderCancellationNotice(activity)}
      ${spotRow}
      ${detailFacts ? `<div class="card-facts-row">${escapeHtml(detailFacts)}</div>` : ''}
      ${activity.description ? `<p class="comment-body">${escapeHtml(activity.description)}</p>` : ''}
      ${cats.length ? `<div class="row-wrap card-tags">${cats.map(category => `<button type="button" class="pill pill-xs pill-filter-btn tone-${getCategoryTone(category)}" data-filter-category="${escapeHtml(category)}" title="See all ${escapeHtml(category)} activities">${escapeHtml(category)}</button>`).join('')}</div>` : ''}
      ${activePeople.length
        ? `<div class="card-joined-block">
            <div class="card-joined-heading">${joinedCountText}</div>
            <div class="card-joined-list">
              ${activePeople.map(p => `<span class="joined-person-chip">${renderAvatar(p.display_name || 'Member', 'xs')}<span class="joined-person-name">${escapeHtml(p.display_name || 'Member')}${user && p.user_id === user.id ? ' (You)' : ''}</span>${p.user_id === activity.creator_id ? `<span class="joined-host-tag">${intent.hostRole}</span>` : ''}</span>`).join('')}
            </div>
          </div>`
        : `<div class="host-chip">${renderAvatar(activity.host_name || 'Member', 'xs')}<span class="hint compact-copy">${intent.host} <strong>${escapeHtml(activity.host_name || 'a member')}</strong> · ${joinedCountText}</span></div>`}
      ${cancelled ? (isJoined || isHost ? '<div><button type="button" id="comments-meetup" class="btn btn-outline btn-sm">View meetup</button></div>' : '') : isJoined ? `<div class="detail-joined-bar"><span class="detail-joined-note">${intent.isHelp ? (isHost ? 'Your help request' : intent.joined) : 'You’re going to this meetup'}</span><button type="button" id="comments-meetup" class="btn btn-outline btn-sm">View meetup</button></div>` :
        canJoin ? `<button type="button" id="comments-join" class="btn btn-primary btn-full" ${full ? 'disabled' : ''}>${full ? (intent.isHelp ? 'Request full' : 'Activity full') : (intent.isHelp ? intent.join : 'Join activity')}</button>` : `<span class="pill pill-neutral">${intent.isHelp ? 'Request ended' : 'Activity ended'}</span>`}
      <div class="detail-actions-bar">
        <div class="content-actions">${user ? `<button type="button" class="btn btn-outline btn-sm" id="comments-focus">${cancelled ? 'Comment' : !isJoined && !isHost ? 'Ask a question' : intent.isHelp ? intent.comment : 'Comment'}</button>` : ''}${!cancelled ? `<button type="button" class="btn btn-outline btn-sm inline-icon-btn" id="comments-share">${SHARE_ICON}<span>Share invite</span></button>` : ''}${user ? renderActivityOwnerActions(activity, user.id) : ''}${!isHost ? '<button type="button" class="btn-link report-action-link" data-comments-report-activity>Report / Block</button>' : ''}</div>
        ${renderActivityLike(activity)}
      </div>
      ${!isJoined && !isHost && currentActivity ? `<p class="hint compact-copy">${intent.isHelp ? 'You can ask in comments before offering to help.' : 'You can ask in comments before joining.'}</p>` : ''}`;
    bindActivityLike(container.querySelector('[data-like-activity]'), activity, user, ctx, { from: returnTab });
    const editButton = container.querySelector('[data-edit-activity]');
    if (editButton) editButton.id = 'comments-edit-activity';
    bindAddToCalendarButtons(container.querySelector('#comments-activity'), [activity], ctx);
    container.querySelectorAll('#comments-activity [data-filter-category]').forEach(btn => {
      btn.onclick = () => ctx.navigate('explore', { filterCategory: btn.dataset.filterCategory });
    });
    bindActivityOwnerActions(container.querySelector('#comments-activity'), [activity], user, ctx, { from: returnTab });
    const commentButton = container.querySelector('#comments-focus');
    if (cancelled) {
      const input = container.querySelector('#comment-body');
      if (input) input.placeholder = 'Add a comment…';
    }
    if (commentButton) commentButton.onclick = () => {
      const input = container.querySelector('#comment-body');
      input?.scrollIntoView({ block: 'end' });
      input?.focus({ preventScroll: true });
    };
    const shareButton = container.querySelector('#comments-share');
    if (shareButton) shareButton.onclick = () => shareActivity(activity, ctx);
    markUpdatesRead();
    markEngagementRead();
    markDiscoveryRead();
    const joinButton = container.querySelector('#comments-join');
    if (joinButton) joinButton.onclick = async () => {
      if (!user) return signIn();
      joinButton.disabled = true;
      try {
        await store.joinActivity(activityId);
        if (!current()) return;
        ctx.showToast(`${intent.confirmTitle} Say hi in comments below.`);
        Promise.resolve(ctx.onJoined?.()).catch(() => {});
        await refreshActivity();
        const input = container.querySelector('#comment-body');
        input?.scrollIntoView({ block: 'end' });
        input?.focus({ preventScroll: true });
      } catch (err) {
        if (!current()) return;
        ctx.showToast(err.message || (intent.isHelp ? 'Could not offer your help.' : 'Could not join activity.'), true);
        joinButton.disabled = false;
      }
    };
    const meetupButton = container.querySelector('#comments-meetup');
    if (meetupButton) meetupButton.onclick = () => ctx.navigate('active', { activityId });
    const muteButton = container.querySelector('#comments-mute');
    if (muteButton) muteButton.onclick = async () => {
      muteButton.disabled = true;
      try {
        await store.setActivityMuted(activityId, !muted);
        muted = !muted;
        renderActivity();
      } catch (err) {
        if (!current()) return;
        ctx.showToast(err.message || 'Could not change notifications.', true);
        muteButton.disabled = false;
      }
    };
    const leaveButton = container.querySelector('#comments-leave');
    if (leaveButton) leaveButton.onclick = () => {
      ctx.showModal(`<h3 class="modal-title">${intent.isHelp ? 'Cancel your help?' : 'Leave activity?'}</h3><div class="row-between"><button type="button" id="comment-leave-cancel" class="btn btn-outline">${intent.isHelp ? 'Keep helping' : 'Stay'}</button><button type="button" id="comment-leave-confirm" class="btn btn-primary">${intent.isHelp ? intent.leave : 'Leave'}</button></div>`);
      document.getElementById('comment-leave-cancel').onclick = ctx.closeModal;
      document.getElementById('comment-leave-confirm').onclick = async event => {
        event.currentTarget.disabled = true;
        try {
          await store.leaveActivity(activityId);
          ctx.closeModal();
          if (!current()) return;
          ctx.showToast(intent.isHelp ? 'You cancelled your help.' : 'You left the activity.');
          await refreshActivity();
        } catch (err) {
          if (!current()) return;
          ctx.showToast(err.message || (intent.isHelp ? 'Could not cancel your help.' : 'Could not leave activity.'), true);
          const button = document.getElementById('comment-leave-confirm');
          if (button) button.disabled = false;
        }
      };
    };
    container.querySelectorAll('[data-comments-report-activity]').forEach((reportButton) => {
      reportButton.onclick = () => {
        if (!user && !store.isDemoMode()) return signIn();
        openModerationModal(ctx, {
          targetType: 'activity', targetId: activityId, targetLabel: 'activity',
          authorId: activity.creator_id, authorName: activity.host_name,
          onDone: () => { refreshActivity(); refreshComments(); },
        });
      };
    });
  }

  async function markUpdatesRead() {
    if (inline || !current() || !user || document.hidden || markingActivity || !activity.updated_at || activity.updated_at === lastActivityRead) return;
    const rect = container.querySelector('#comments-activity')?.getBoundingClientRect();
    if (!rect || rect.bottom <= 0 || rect.top >= innerHeight) return;
    markingActivity = true;
    const through = activity.updated_at;
    try {
      await store.markActivityUpdatesRead(activityId, through);
      if (current()) lastActivityRead = through;
    } catch { /* Retry when the activity is visible again. */ }
    finally { markingActivity = false; }
  }

  async function markEngagementRead() {
    if (inline || !current() || !user || document.hidden || markingEngagement || !engagementThrough ||
      engagementThrough === lastEngagementRead) return;
    const rect = container.querySelector('#comments-activity')?.getBoundingClientRect();
    if (!rect || rect.bottom <= 0 || rect.top >= innerHeight) return;
    markingEngagement = true;
    const through = engagementThrough;
    try {
      await store.markActivityEngagementRead(activityId, through);
      if (current()) lastEngagementRead = through;
    } catch { /* Retry when these activity details are visible again. */ }
    finally { markingEngagement = false; }
  }

  async function markDiscoveryRead() {
    if (inline || !current() || !user || document.hidden || markingDiscovery || !discoveryThrough || discoveryThrough === lastDiscoveryRead) return;
    const rect = container.querySelector('#comments-activity')?.getBoundingClientRect();
    if (!rect || rect.bottom <= 0 || rect.top >= innerHeight) return;
    markingDiscovery = true;
    const through = discoveryThrough;
    try {
      await store.markActivityDiscoveryRead(activityId, through);
      if (current()) lastDiscoveryRead = through;
    } catch { /* Retry once the activity details are visible again. */ }
    finally { markingDiscovery = false; }
  }

  async function refreshActivity() {
    // Snapshot only notices already fetched, then load the details they describe.
    // A newer like/join arriving during these requests must stay unread.
    const notices = !inline && user ? await store.listNotifications().catch(() => []) : [];
    if (!current()) return;
    // listNotifications is newest-first; retain its exact timestamp precision.
    const through = notices.find(note => note.activity_id === activityId && !note.read_at &&
      ['activity_liked', 'activity_joined'].includes(note.kind))?.created_at || '';
    const discoveredThrough = notices.find(note => note.activity_id === activityId && !note.read_at && note.kind === 'activity_created')?.created_at || '';
    const [latest, nextMuted] = await Promise.all([store.listActivities(), !inline && user ? store.getActivityMuted(activityId) : false]);
    if (!current()) return;
    const next = latest.find(a => a.id === activityId);
    if (!next) {
      if (inline) {
        cleanupCommentsResources();
        container.innerHTML = '<p class="hint compact-copy">This activity is no longer available.</p>';
      } else ctx.navigate(returnTab);
      return;
    }
    activity = next;
    muted = nextMuted;
    engagementThrough = through;
    discoveryThrough = discoveredThrough;
    renderActivity();
  }

  renderActivity();
  if (!user) return;
  const list = container.querySelector('#comments-list');
  const headingEl = container.querySelector('#comments-heading');
  const composer = container.querySelector('#comment-body');
  const send = container.querySelector('#comment-send');
  const earlier = container.querySelector('#comments-earlier');
  const latestButton = container.querySelector('#comments-latest');
  const errorBox = container.querySelector('#comments-load-error');
  const syncComposerHeight = () => {
    composer.style.height = 'auto';
    const height = composer.scrollHeight + 2;
    composer.style.height = `${Math.min(height, 120)}px`;
    composer.style.overflowY = height > 120 ? 'auto' : 'hidden';
  };
  syncComposerHeight();
  const atLatest = () => {
    if (!rows.length || !list.lastElementChild) return true;
    const latest = list.lastElementChild.getBoundingClientRect();
    const heading = container.querySelector('.conversation-heading').getBoundingClientRect();
    const headerBottom = inline ? document.querySelector('.app-header')?.getBoundingClientRect().bottom || 0 : 0;
    const navTop = document.querySelector('.bottom-nav')?.getBoundingClientRect().top ?? innerHeight;
    return latest.bottom > Math.max(0, heading.bottom, headerBottom) && latest.bottom <= Math.min(innerHeight, navTop) + 1;
  };
  const visibleNow = () => current() && !document.hidden;
  let lastMarked = '';
  let marking = false;

  async function markRead() {
    if (!visibleNow() || !initialLoaded || !atLatest() || marking || !rows.length) return;
    const through = rows[rows.length - 1].created_at;
    if (!through || through <= lastMarked) return;
    marking = true;
    try {
      await store.markActivityCommentsRead(activityId, through);
      if (current()) lastMarked = through;
    } catch { /* A later scroll or refresh retries without interrupting the conversation. */ }
    finally { marking = false; }
  }

  function jumpToLatest() {
    if (!current()) return;
    list.lastElementChild?.scrollIntoView({ block: 'end', behavior: 'smooth' });
    latestButton.classList.add('hidden');
    setTimeout(markRead, 400);
  }

  function renderRows({ stick = false, preserveAnchor = true } = {}) {
    if (!current()) return;
    const anchor = preserveAnchor ? Array.from(list.children).find(el => el.getBoundingClientRect().bottom > 70) : null;
    const anchorId = anchor?.dataset.commentId;
    const anchorTop = anchor?.getBoundingClientRect().top;
    if (headingEl) headingEl.textContent = rows.length ? `Comments · ${rows.length}` : 'Comments';
    if (inline) ctx.onCommentCountChange?.({ loaded: rows.length, hasEarlier });
    list.innerHTML = rows.length ? groupCommentThreads(rows).map(({ comment: row, isReply, replyToName }) => {
      const own = row.author_id === user.id;
      const canEdit = own && row.id !== activity.cancellation_comment_id;
      const isAuthorHost = row.author_id === activity.creator_id;
      const liked = Boolean(row.liked_by_me);
      const likeCount = Number(row.like_count) || 0;
      return `<article class="card stack-sm comment-entry${own ? ' comment-entry-own' : ''}${isReply ? ' comment-reply-entry' : ''}" data-comment-id="${escapeHtml(row.id)}">
        <div class="comments-header"><div class="comment-meta">${renderAvatar(row.display_name || 'Member', 'sm')}<strong>${escapeHtml(row.display_name || 'Member')}</strong>${isAuthorHost ? `<span class="joined-host-tag">${getActivityIntentLabels(activity).hostRole}</span>` : ''}
          <time class="hint" datetime="${escapeHtml(row.created_at)}">${escapeHtml(commentTime(row.created_at))}${row.updated_at && row.updated_at !== row.created_at ? ' · edited' : ''}</time></div>
          ${canEdit || !own ? `<details class="comment-menu"><summary aria-label="Comment options for ${escapeHtml(row.display_name || 'Member')}">${MORE_ICON}</summary><div class="comment-actions">
            ${own ? `<button type="button" class="btn-link" data-comment-edit="${escapeHtml(row.id)}">Edit</button><button type="button" class="btn-link" data-comment-delete="${escapeHtml(row.id)}">Delete</button>` : `<button type="button" class="btn-link" data-comment-report="${escapeHtml(row.id)}">Report / Block</button>`}
          </div></details>` : ''}</div>
        ${isReply && replyToName ? `<div class="comment-reply-tag">Replying to ${escapeHtml(replyToName)}</div>` : ''}
        ${canEdit && editing === row.id ? `<form class="stack-sm" data-comment-edit-form="${escapeHtml(row.id)}"><label class="sr-only" for="edit-${escapeHtml(row.id)}">Edit comment</label><textarea id="edit-${escapeHtml(row.id)}" class="textarea" name="body" maxlength="${MAX_BODY}" required>${escapeHtml(editDraft)}</textarea><div class="row-wrap"><button class="btn btn-primary btn-sm" type="submit">Save</button><button class="btn btn-outline btn-sm" type="button" data-comment-edit-cancel>Cancel</button></div></form>` : `<p class="comment-body">${escapeHtml(row.body)}</p><div class="comment-footer-actions"><button type="button" class="comment-action-btn comment-like-btn${liked ? ' is-liked' : ''}" data-comment-like="${escapeHtml(row.id)}" aria-pressed="${liked}"${liked ? ` style="--like-heart-color:${getLikeHeartColor(`acomment:${row.id}`)}"` : ''}>${HEART_ICON}<span>${likeCount > 0 ? likeCount : 'Like'}</span></button><button type="button" class="comment-action-btn" data-comment-reply="${escapeHtml(row.id)}">Reply</button></div>`}
      </article>`;
    }).join('') : '<p class="hint compact-copy conversation-empty">Say hi or sort out the details together.</p>';
    if (stick) list.lastElementChild?.scrollIntoView({ block: 'end' });
    else if (anchorId && anchorTop != null) {
      const nextAnchor = Array.from(list.children).find(el => el.dataset.commentId === anchorId);
      if (nextAnchor) window.scrollBy(0, nextAnchor.getBoundingClientRect().top - anchorTop);
    }
    list.querySelectorAll('[data-comment-edit]').forEach(button => {
      button.onclick = () => {
        editing = button.dataset.commentEdit;
        editDraft = rows.find(row => row.id === editing)?.body || '';
        saveDraft();
        renderRows();
        list.querySelector('[data-comment-edit-form] textarea')?.focus();
      };
    });
    const editForm = list.querySelector('[data-comment-edit-form]');
    if (editForm) {
      editForm.elements.body.oninput = () => { editDraft = editForm.elements.body.value; saveDraft(); };
      editForm.querySelector('[data-comment-edit-cancel]').onclick = () => { editing = null; editDraft = ''; saveDraft(); renderRows(); refreshComments(); };
      setEditSaving(pendingEdits.has(draftKey));
      editForm.onsubmit = async event => {
        event.preventDefault();
        if (busy || pendingEdits.has(draftKey) || !editDraft.trim()) return;
        const editId = editing, outgoingEdit = editDraft.trim();
        saveDraft();
        let promise;
        promise = (async () => {
          try {
            const updated = await store.updateActivityComment(editId, outgoingEdit);
            const saved = drafts.get(draftKey);
            if (saved?.editing === editId && saved.editDraft.trim() === outgoingEdit) {
              drafts.set(draftKey, { ...saved, editing: null, editDraft: '', loadedRows: [] });
            }
            return updated;
          } finally {
            if (pendingEdits.get(draftKey)?.promise === promise) pendingEdits.delete(draftKey);
          }
        })();
        const pending = { promise, editId };
        pendingEdits.set(draftKey, pending);
        await showPendingEdit(pending);
      };
    }
    list.querySelectorAll('[data-comment-delete]').forEach(button => {
      button.onclick = () => {
        const id = button.dataset.commentDelete;
        ctx.showModal(`<h3 class="modal-title">Delete comment?</h3><div class="row-between"><button type="button" id="comment-delete-cancel" class="btn btn-outline">Cancel</button><button type="button" id="comment-delete-confirm" class="btn btn-danger">Delete</button></div>`);
        document.getElementById('comment-delete-cancel').onclick = ctx.closeModal;
        document.getElementById('comment-delete-confirm').onclick = async event => {
          event.currentTarget.disabled = true;
          busy = true;
          try {
            await store.deleteActivityComment(id);
            ctx.closeModal();
            if (!current()) return;
            rows = rows.filter(row => row.id !== id);
            renderRows();
          } catch (err) {
            if (!current()) return;
            ctx.showToast(err.message || 'Could not delete comment.', true);
            const confirm = document.getElementById('comment-delete-confirm');
            if (confirm) confirm.disabled = false;
          } finally { busy = false; flushRefresh(); }
        };
      };
    });
    list.querySelectorAll('[data-comment-like]').forEach(button => {
      button.onclick = async () => {
        const id = button.dataset.commentLike;
        const target = rows.find(item => item.id === id);
        if (!target) return;
        const prevLiked = Boolean(target.liked_by_me);
        const prevCount = Number(target.like_count) || 0;
        const nextLiked = !prevLiked;
        target.liked_by_me = nextLiked;
        target.like_count = Math.max(0, prevCount + (nextLiked ? 1 : -1));
        if (nextLiked) getLikeHeartColor(`acomment:${id}`, true);
        renderRows();
        try {
          const result = await store.setActivityCommentLike(id, nextLiked);
          if (!current()) return;
          target.liked_by_me = result.liked_by_me;
          target.like_count = result.like_count;
          renderRows();
        } catch (err) {
          if (!current()) return;
          target.liked_by_me = prevLiked;
          target.like_count = prevCount;
          renderRows();
          ctx.showToast(err.message || 'Could not update like.', true);
        }
      };
    });
    list.querySelectorAll('[data-comment-reply]').forEach(button => {
      button.onclick = () => {
        const target = rows.find(item => item.id === button.dataset.commentReply);
        if (!target) return;
        replyingTo = { id: target.id, displayName: target.display_name || 'Member' };
        draft = { ...draft, clientId: uuid() };
        saveDraft();
        const bar = container.querySelector('#comment-reply-bar');
        const label = container.querySelector('#comment-reply-label');
        if (label) label.textContent = `Replying to ${replyingTo.displayName}`;
        bar?.classList.remove('hidden');
        composer?.focus();
      };
    });
    list.querySelectorAll('[data-comment-report]').forEach(button => {
      button.onclick = () => {
        const row = rows.find(item => item.id === button.dataset.commentReport);
        openModerationModal(ctx, { targetType: 'comment', targetId: row.id, targetLabel: 'comment',
          authorId: row.author_id, authorName: row.display_name,
          onDone: () => { rows = []; oldest = null; refreshComments(); },
        });
      };
    });
  }

  function setEditSaving(saving) {
    const form = list.querySelector('[data-comment-edit-form]');
    if (!form) return;
    form.elements.body.readOnly = saving;
    const button = form.querySelector('[type="submit"]');
    button.disabled = saving;
    button.textContent = saving ? 'Saving…' : 'Save';
  }

  async function showPendingEdit(pending) {
    busy = true;
    // A reopened thread may still be loading. Keep its saved editor visible
    // and read-only until this same request settles; never submit it again.
    if (!initialLoaded && rows.length) renderRows({ preserveAnchor: false });
    setEditSaving(true);
    try {
      const updated = await pending.promise;
      if (!current()) return;
      const saved = drafts.get(draftKey);
      editing = saved?.editing || null;
      editDraft = saved?.editDraft || '';
      rows = rows.map(row => row.id === pending.editId ? { ...row, ...updated } : row);
      renderRows();
      queuedRefresh = true;
    } catch (err) {
      if (current()) ctx.showToast(err.message || 'Could not save comment.', true);
    } finally {
      busy = false;
      if (current()) {
        setEditSaving(false);
        if (!initialLoaded) queuedRefresh = true;
        flushRefresh();
      }
    }
  }

  function mergeLatest(incoming) {
    if (!incoming.length) { rows = []; return; }
    const first = incoming[0];
    const earlierRows = rows.filter(row => row.created_at < first.created_at || (row.created_at === first.created_at && row.id < first.id));
    const byId = new Map([...earlierRows, ...incoming].map(row => [row.id, row]));
    rows = sortComments([...byId.values()]);
  }

  function flushRefresh() {
    if (queuedRefresh && !busy && (!editing || !initialLoaded)) { queuedRefresh = false; refreshComments(); }
  }

  async function refreshComments() {
    if (!visibleNow()) return;
    if (busy || (editing && initialLoaded) || list.querySelector('details[open]') || document.getElementById('modal-backdrop')) { queuedRefresh = true; return; }
    if (refreshing) { queuedRefresh = true; return; }
    refreshing = true;
    const stick = !inline && initialLoaded && atLatest() && document.activeElement !== composer;
    const oldLast = rows.at(-1)?.id;
    try {
      let page = await store.listActivityComments(activityId, { limit: PAGE_SIZE });
      let incoming = page;
      const previousFirst = rows[0];
      // Re-read the displayed window so edits/deletes in loaded older comments are reflected too.
      let remainingPages = Math.ceil(rows.length / PAGE_SIZE) + 1;
      while (previousFirst && page.length === PAGE_SIZE && remainingPages-- > 0 &&
        (page[0].created_at > previousFirst.created_at ||
          (page[0].created_at === previousFirst.created_at && page[0].id > previousFirst.id))) {
        page = await store.listActivityComments(activityId, {
          before: { created_at: page[0].created_at, id: page[0].id }, limit: PAGE_SIZE,
        });
        if (!current()) return;
        incoming = [...page, ...incoming];
      }
      if (!current()) return;
      if (page.length < PAGE_SIZE) { rows = sortComments([...new Map(incoming.map(row => [row.id, row])).values()]); hasEarlier = false; }
      else mergeLatest(incoming);
      if (!oldest) { oldest = rows[0] ? { created_at: rows[0].created_at, id: rows[0].id } : null; hasEarlier = incoming.length === PAGE_SIZE; }
      if (editing && !rows.some(row => row.id === editing)) { editing = null; editDraft = ''; saveDraft(); }
      earlier.classList.toggle('hidden', !hasEarlier);
      errorBox.classList.add('hidden');
      list.setAttribute('aria-busy', 'false');
      renderRows({ stick, preserveAnchor: initialLoaded });
      if (initialLoaded && oldLast && oldLast !== rows.at(-1)?.id && !stick) latestButton.classList.remove('hidden');
      initialLoaded = true;
      await markRead();
    } catch (err) {
      if (!current()) return;
      list.setAttribute('aria-busy', 'false');
      if (!initialLoaded) list.innerHTML = '';
      container.querySelector('#comments-load-message').textContent = err.message || 'Could not load comments.';
      errorBox.classList.remove('hidden');
    } finally { refreshing = false; }
  }

  earlier.onclick = async () => {
    if (busy || refreshing || !oldest) return;
    earlier.disabled = true;
    try {
      const incoming = await store.listActivityComments(activityId, { before: oldest, limit: PAGE_SIZE });
      if (!current()) return;
      rows = sortComments([...new Map([...incoming, ...rows].map(row => [row.id, row])).values()]);
      if (incoming.length) oldest = { created_at: incoming[0].created_at, id: incoming[0].id };
      hasEarlier = incoming.length === PAGE_SIZE;
      renderRows();
      earlier.classList.toggle('hidden', !hasEarlier);
    } catch (err) { if (current()) ctx.showToast(err.message || 'Could not load earlier comments.', true); }
    finally { if (current()) earlier.disabled = false; }
  };
  composer.oninput = () => {
    draft = { body: composer.value, clientId: uuid() };
    saveDraft();
    syncComposerHeight();
    container.querySelector('#comment-send-error').classList.add('hidden');
  };
  container.querySelector('#comment-reply-cancel')?.addEventListener('click', () => {
    replyingTo = null;
    draft = { ...draft, clientId: uuid() };
    saveDraft();
    container.querySelector('#comment-reply-bar')?.classList.add('hidden');
  });
  function syncSavedComposer() {
    const saved = drafts.get(draftKey);
    if (!saved) return;
    draft = { body: saved.body, clientId: saved.clientId };
    replyingTo = saved.replyingTo || null;
    composer.value = draft.body;
    syncComposerHeight();
    const replyBar = container.querySelector('#comment-reply-bar');
    replyBar?.classList.toggle('hidden', !replyingTo);
    const replyLabel = container.querySelector('#comment-reply-label');
    if (replyLabel) replyLabel.textContent = replyingTo ? `Replying to ${replyingTo.displayName}` : '';
  }

  async function showPendingSend(pending) {
    busy = true;
    send.disabled = true;
    send.textContent = 'Sending…';
    const error = container.querySelector('#comment-send-error');
    error.classList.add('hidden');
    try {
      const added = await pending.promise;
      if (!current()) return;
      syncSavedComposer();
      if (!firstCommentPrompted) { firstCommentPrompted = true; Promise.resolve(ctx.onJoined?.()).catch(() => {}); }
      rows = sortComments([...new Map([...rows, added].map(row => [row.id, row])).values()]);
      renderRows({ stick: !inline && !pending.outgoing.parentId });
      queuedRefresh = true;
      await markRead();
    } catch (err) {
      if (!current()) return;
      error.textContent = err.message || 'Could not send. Try again.';
      error.classList.remove('hidden');
    } finally {
      busy = false;
      if (current()) {
        send.disabled = false;
        send.textContent = 'Send';
        if (!initialLoaded) queuedRefresh = true;
        flushRefresh();
      }
    }
  }

  container.querySelector('#comment-form').onsubmit = async event => {
    event.preventDefault();
    if (busy || pendingSends.has(draftKey) || !composer.value.trim()) return;
    const outgoing = { ...draft, body: composer.value.trim(), parentId: replyingTo?.id || null };
    saveDraft();
    let promise;
    promise = (async () => {
      try {
        const added = await store.addActivityComment(activityId, outgoing.body, outgoing.clientId, outgoing.parentId);
        // This commit is independent of the mounted view. A collapse/reopen must
        // not leave a successful message in the draft or dispatch it twice.
        const saved = drafts.get(draftKey);
        if (saved?.clientId === outgoing.clientId && saved.body.trim() === outgoing.body &&
          (saved.replyingTo?.id || null) === outgoing.parentId) {
          drafts.set(draftKey, { ...saved, body: '', clientId: uuid(), replyingTo: null });
        }
        return added;
      } finally {
        if (pendingSends.get(draftKey)?.promise === promise) pendingSends.delete(draftKey);
      }
    })();
    const pending = { promise, outgoing };
    pendingSends.set(draftKey, pending);
    await showPendingSend(pending);
  };
  const pendingSend = pendingSends.get(draftKey);
  if (pendingSend) showPendingSend(pendingSend);
  const pendingEdit = pendingEdits.get(draftKey);
  if (pendingEdit) showPendingEdit(pendingEdit);
  latestButton.onclick = jumpToLatest;
  container.querySelector('#comments-retry').onclick = refreshComments;
  const onVisibility = () => { if (!document.hidden) { refreshComments(); refreshActivity().catch(() => {}); } };
  const onScroll = () => { markUpdatesRead(); markEngagementRead(); markDiscoveryRead(); if (atLatest()) { latestButton.classList.add('hidden'); markRead(); } };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', syncConversationTop, { passive: true });
  const poll = setInterval(() => {
    if (visibleNow()) { refreshComments(); if (!container.querySelector('#comments-activity details[open]')) refreshActivity().catch(() => {}); }
  }, 10000);
  cleanup = () => {
    saveDraft();
    clearInterval(poll);
    unsubscribe();
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', syncConversationTop);
  };
  try {
    unsubscribe = store.subscribeActivityComments(activityId, event => {
      if (!current()) return;
      if (event?.eventType === 'DELETE' && event.old?.id && !busy && !editing) {
        rows = rows.filter(row => row.id !== event.old.id);
        renderRows();
      }
      refreshComments();
    }) || (() => {});
  } catch { /* Polling keeps comments current if realtime cannot connect. */ }
  await Promise.all([refreshComments(), refreshActivity().catch(() => {})]);
  if (current() && ctx.params?.focusComments && composer?.isConnected) {
    composer.scrollIntoView({ block: 'end' });
    composer.focus({ preventScroll: true });
  }
}

import { escapeHtml, formatFriendlyDate } from '../constants.js';
import { buildActivityUrl, buildPostUrl } from '../activity-links.js';
import { UNLIMITED_GROUP_SIZE, formatActivitySchedule, getFlexibleTimeMode, isUnlimitedGroupSize } from '../activity-order.js';
import { store } from '../store.js';
import { formatParticipationLabel, isHelpRequest } from '../activity-intent.js';
import { CANCELLATION_MESSAGE_MAX, isCancelledActivity } from '../activity-cancellation.js';

export const SHARE_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4m0-11-6.8 4"/></svg>';
export const CHAT_BUBBLE_ICON = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
export const MAP_PIN_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z"/><circle cx="12" cy="11" r="2.2"/></svg>';
export const CALENDAR_PLUS_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4"/></svg>';
export const REPEAT_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>';

export function renderActivityConversationLink(activity, { compact = false } = {}) {
  const id = escapeHtml(activity.id);
  const count = Math.max(0, Number(activity.comment_count) || 0);
  if (compact) {
    return `<button type="button" class="activity-conversation-link is-compact" data-comments="${id}" data-inline-comments="${id}" data-compact-comments="true" aria-expanded="false" aria-controls="inline-comments-${id}" aria-label="Comments for ${escapeHtml(activity.title)}">${CHAT_BUBBLE_ICON}<span class="conversation-count" data-conversation-count>${count}</span><span class="conversation-unread hidden" data-conversation-unread="${id}"></span></button>`;
  }
  return `<button type="button" class="activity-conversation-link" data-comments="${id}" data-inline-comments="${id}" aria-expanded="false" aria-controls="inline-comments-${id}" aria-label="Comments for ${escapeHtml(activity.title)}">
    ${CHAT_BUBBLE_ICON}
    <span>Comments</span><span class="conversation-count" data-conversation-count>${count || ''}</span>
    <span class="conversation-unread hidden" data-conversation-unread="${id}"></span>
  </button>`;
}

export function renderActivityCommentPanel(activity) {
  return `<section id="inline-comments-${escapeHtml(activity.id)}" class="inline-comments-panel" data-inline-panel hidden aria-label="Comments for ${escapeHtml(activity.title)}"></section>`;
}

export function buildMapsUrl(activity) {
  if (!activity) return null;
  const lat = activity.meeting_lat != null ? Number(activity.meeting_lat) : NaN;
  const lng = activity.meeting_lng != null ? Number(activity.meeting_lng) : NaN;
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
  }
  const spot = String(activity.meeting_spot || '').trim();
  if (!spot) return null;
  const city = String(activity.city || '').trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([spot, city].filter(Boolean).join(', '))}`;
}

export function renderMeetingPlaceLink(activity) {
  const label = [activity?.meeting_spot, activity?.city].filter(Boolean).join(' · ') || 'Meeting pin';
  const url = buildMapsUrl(activity);
  return url ? `<a class="meeting-place-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(label)} — open in Google Maps">${escapeHtml(label)}</a>` : escapeHtml(label);
}

export function renderOpenInMapsLink(activity) {
  const url = buildMapsUrl(activity);
  if (!url) return '';
  return `<a class="btn-link inline-map-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${MAP_PIN_ICON}<span>Open in maps</span></a>`;
}

function escapeIcsText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function offsetIsoToCompact(isoDate, offsetDays = 0) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + offsetDays);
  return `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}`;
}

function addMinutesWithRollover(hm, minutes) {
  const [h, m] = hm.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const dayOffset = Math.floor(total / 1440);
  const rem = ((total % 1440) + 1440) % 1440;
  return { hm: `${pad2(Math.floor(rem / 60))}:${pad2(rem % 60)}`, dayOffset };
}

export function buildActivityIcs(activity, now = new Date()) {
  if (!activity?.activity_date || !/^\d{4}-\d{2}-\d{2}$/.test(activity.activity_date)) return null;
  if (getFlexibleTimeMode(activity)) return null;
  const rawStart = String(activity.start_time || '').trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d/.test(rawStart)) return null;
  const dateCompact = activity.activity_date.replace(/-/g, '');
  const startHM = rawStart.slice(0, 5);
  const rawEnd = String(activity.end_time || '').trim();
  const validEnd = /^([01]\d|2[0-3]):[0-5]\d/.test(rawEnd) && rawEnd.slice(0, 5) !== startHM;
  let endHM;
  let endDayOffset;
  if (validEnd) {
    endHM = rawEnd.slice(0, 5);
    endDayOffset = endHM < startHM ? 1 : 0;
  } else {
    const added = addMinutesWithRollover(startHM, 60);
    endHM = added.hm;
    endDayOffset = added.dayOffset;
  }
  const endDateCompact = offsetIsoToCompact(activity.activity_date, endDayOffset);
  const dtStart = `${dateCompact}T${startHM.replace(':', '')}00`;
  const dtEnd = `${endDateCompact}T${endHM.replace(':', '')}00`;
  const dtStamp = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;
  const url = buildActivityUrl(activity.id);
  const title = String(activity.title || 'Wanna Join? activity').trim();
  const location = [activity.meeting_spot, activity.city].filter(Boolean).join(', ');
  const description = [activity.description, `Open in Wanna Join?: ${url}`].filter(Boolean).join('\n\n');
  const uid = `${String(activity.id || dateCompact).replace(/[^a-zA-Z0-9._-]/g, '-')}@wannajoin.app`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Wanna Join?//Activities//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(title)}`,
    ...(location ? [`LOCATION:${escapeIcsText(location)}`] : []),
    `DESCRIPTION:${escapeIcsText(description)}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-PT30M',
    `DESCRIPTION:${escapeIcsText(`${title} starts in 30 minutes`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n');
}

export function renderAddToCalendarButton(activity) {
  if (!buildActivityIcs(activity)) return '';
  return `<button type="button" class="btn-link inline-map-link" data-add-calendar="${escapeHtml(activity.id)}">${CALENDAR_PLUS_ICON}<span>Add to phone calendar</span></button>`;
}

export function downloadActivityIcs(activity, ctx) {
  const ics = buildActivityIcs(activity);
  if (!ics) return;
  const slug = String(activity.title || 'activity').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'activity';
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `wanna-join-${slug}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  ctx?.showToast?.('Calendar event saved (30 min reminder included).');
}

export function bindAddToCalendarButtons(container, activities, ctx) {
  if (!container) return;
  container.querySelectorAll('[data-add-calendar]').forEach(button => {
    button.onclick = () => {
      const activity = activities.find(item => item.id === button.dataset.addCalendar);
      if (activity) downloadActivityIcs(activity, ctx);
    };
  });
}

function localDateString(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function buildHostAgainParams(activity, now = new Date()) {
  const params = { from: 'active', isHostAgain: true };
  if (!activity) return params;
  const title = String(activity.title || '').trim();
  if (title) params.prefillTitle = title;
  const description = String(activity.description || '').trim();
  if (description) params.prefillDescription = description;
  const categories = Array.isArray(activity.categories) && activity.categories.length
    ? activity.categories.filter(Boolean)
    : (activity.category ? [activity.category] : []);
  if (categories.length) params.prefillCategories = [...categories];
  const city = String(activity.city || '').trim();
  if (city) params.prefillCity = city;
  const spot = String(activity.meeting_spot || '').trim();
  if (spot) params.prefillSpot = spot;
  if (activity.max_people != null && isUnlimitedGroupSize(activity.max_people)) {
    params.prefillMaxPeople = UNLIMITED_GROUP_SIZE;
  } else if (Number.isInteger(Number(activity.max_people)) && Number(activity.max_people) >= 2 && Number(activity.max_people) <= 12) {
    params.prefillMaxPeople = Number(activity.max_people);
  }
  const lat = activity.meeting_lat != null ? Number(activity.meeting_lat) : NaN;
  const lng = activity.meeting_lng != null ? Number(activity.meeting_lng) : NaN;
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    params.prefillPin = { lat, lng };
  }
  const today = localDateString(now);
  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrow = localDateString(tomorrowDate);
  const flexMode = getFlexibleTimeMode(activity, today);
  if (flexMode) {
    params.prefillFlexWindow = flexMode;
    if (flexMode === 'day') params.prefillDate = tomorrow;
    return params;
  }
  const rawStart = String(activity.start_time || '').trim().slice(0, 5);
  const rawEnd = String(activity.end_time || '').trim().slice(0, 5);
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(rawStart)) {
    const [sh, sm] = rawStart.split(':').map(Number);
    const startMins = sh * 60 + sm;
    const nowMins = now.getHours() * 60 + now.getMinutes();
    params.prefillDate = startMins >= nowMins + 15 ? today : tomorrow;
    params.prefillStart = rawStart;
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(rawEnd) && rawEnd !== rawStart) {
      params.prefillEnd = rawEnd;
    }
  } else {
    params.prefillDate = tomorrow;
  }
  return params;
}

const AVATAR_TONES = ['green', 'teal', 'amber', 'blue', 'plum', 'brown'];

export function renderAvatar(name, size = 'sm') {
  const clean = String(name || 'M').trim();
  const key = (clean || 'm').toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  const tone = AVATAR_TONES[hash % AVATAR_TONES.length];
  const initial = (clean ? clean.charAt(0) : 'M').toUpperCase();
  return `<span class="mini-avatar mini-avatar-${size} avatar-tone-${tone}" aria-hidden="true">${escapeHtml(initial)}</span>`;
}

export function buildShareActivityMessage(activity, formatFriendly = formatFriendlyDate) {
  const title = String(activity?.title || 'Wanna Join? activity').trim();
  const when = formatActivitySchedule(activity, formatFriendly);
  const place = [activity?.meeting_spot, activity?.city].filter(Boolean).join(' · ');
  const maxPeople = activity?.max_people != null ? Number(activity.max_people) : NaN;
  let spotsLine = '';
  if (Number.isFinite(maxPeople) && maxPeople > 0) {
    if (isUnlimitedGroupSize(maxPeople)) {
      const going = Number(activity?.participant_count || 0);
      spotsLine = going > 0 ? `👥 ${going} going · Open group` : '👥 Open to anyone';
    } else {
      const spotsLeft = Math.max(0, maxPeople - Number(activity?.participant_count || 0));
      spotsLine = spotsLeft > 0
        ? `👥 ${spotsLeft === 1 ? '1 spot left' : `${spotsLeft} spots left`}`
        : '👥 Currently full';
    }
  }
  return [
    title,
    when ? `📅 ${when}` : '',
    place ? `📍 ${place}` : '',
    isHelpRequest(activity) ? `👥 ${formatParticipationLabel(activity)}` : spotsLine,
    isHelpRequest(activity) ? 'Can you lend a hand?' : 'Wanna join?',
  ].filter(Boolean).join('\n');
}

export async function shareActivity(activity, ctx) {
  if (!activity?.id) return;
  const shareUrl = buildActivityUrl(activity.id, window.location);
  const shareText = buildShareActivityMessage(activity, formatFriendlyDate);
  if (navigator.share) {
    try {
      await navigator.share({ title: activity.title, text: shareText, url: shareUrl });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
    ctx.showToast('Invite link copied!');
  } catch {
    ctx.showToast('Could not copy link.', true);
  }
}

export async function sharePost(post, ctx) {
  if (!post?.id) return;
  const shareUrl = buildPostUrl(post.id, window.location);
  const snippet = String(post.reflection || post.activity_title || 'Shared an experience').trim().slice(0, 120);
  const shareText = `${[`“${snippet}”`, post.activity_title, post.city].filter(Boolean).join(' · ')} — Wanna Join?`;
  if (navigator.share) {
    try {
      await navigator.share({ title: post.activity_title || 'Wanna Join?', text: shareText, url: shareUrl });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
    ctx.showToast('Post link copied!');
  } catch {
    ctx.showToast('Could not copy link.', true);
  }
}

export async function shareApp(ctx) {
  const shareUrl = 'https://regularjohans.github.io/wannajoin/';
  const shareText = 'Find everyday activities nearby or post your own — Wanna join?';
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Wanna Join?', text: shareText, url: shareUrl });
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
    ctx.showToast('App link copied!');
  } catch {
    ctx.showToast('Could not copy link.', true);
  }
}

export function renderActivityOwnerActions(activity, userId, { showDelete = true } = {}) {
  if (!userId || activity.creator_id !== userId || isCancelledActivity(activity)) return '';
  const cancelLabel = isHelpRequest(activity) ? 'Cancel request' : 'Cancel activity';
  return `<button type="button" class="btn btn-outline btn-sm" data-edit-activity="${escapeHtml(activity.id)}">Edit</button>
    ${showDelete ? `<button type="button" class="btn btn-danger-outline btn-sm" data-delete-activity="${escapeHtml(activity.id)}">${activity.status === 'open' ? cancelLabel : isHelpRequest(activity) ? 'Delete request' : 'Delete'}</button>` : ''}`;
}

export function bindActivityOwnerActions(container, activities, user, ctx, { from = 'explore', onDeleted } = {}) {
  const owned = id => user?.id && activities.find(activity => activity.id === id && activity.creator_id === user.id && !isCancelledActivity(activity));
  container.querySelectorAll('[data-edit-activity]').forEach(button => {
    button.onclick = () => {
      if (owned(button.dataset.editActivity)) ctx.navigate('post', { activityId: button.dataset.editActivity, from });
    };
  });
  container.querySelectorAll('[data-delete-activity]').forEach(button => {
    button.onclick = () => {
      const activity = owned(button.dataset.deleteActivity);
      if (!activity || !button.isConnected) return;
      const noun = isHelpRequest(activity) ? 'request' : 'activity';
      const cancelling = activity.status === 'open';
      const actionLabel = `${cancelling ? 'Cancel' : 'Delete'} ${noun}`;
      ctx.showModal(`<div class="stack-md" id="delete-activity-dialog">
        <h3 class="modal-title">${actionLabel}?</h3>
        <p class="compact-copy">${cancelling ? `This removes the ${noun} from Activities. People who joined will be notified and can still see it in Meetups.` : `This removes the ${noun} from Activities and Meetups. Shared posts stay in Posts.`}</p>
        ${cancelling ? `<div class="field"><label class="label" for="cancel-activity-message">Message to participants <span class="hint">optional</span></label><textarea id="cancel-activity-message" class="textarea" maxlength="${CANCELLATION_MESSAGE_MAX}" rows="3" placeholder="Sorry, I can’t make it today. I’ll create a new activity for tomorrow."></textarea></div>` : ''}
        <p class="card-danger compact-copy hidden" role="alert" data-delete-error></p>
        <div class="row-wrap">
          <button type="button" class="btn btn-outline" data-delete-cancel>${cancelling ? `Keep ${noun}` : 'Cancel'}</button>
          <button type="button" class="btn btn-danger" data-delete-confirm>${actionLabel}</button>
        </div>
      </div>`);
      const dialog = document.getElementById('delete-activity-dialog');
      const confirm = dialog.querySelector('[data-delete-confirm]');
      const cancel = dialog.querySelector('[data-delete-cancel]');
      const error = dialog.querySelector('[data-delete-error]');
      const message = dialog.querySelector('#cancel-activity-message');
      cancel.onclick = ctx.closeModal;
      let saving = false;
      confirm.onclick = async () => {
        if (saving) return;
        saving = true;
        confirm.disabled = cancel.disabled = true;
        if (message) message.disabled = true;
        confirm.textContent = cancelling ? 'Cancelling…' : 'Deleting…';
        error.classList.add('hidden');
        try {
          if (cancelling) await store.cancelActivity(activity.id, { message: message.value.trim() });
          else await store.deleteActivity(activity.id);
        } catch (err) {
          if (!dialog.isConnected) return;
          error.textContent = err.message || `Could not ${cancelling ? 'cancel' : 'delete'} the ${noun}. Try again.`;
          error.classList.remove('hidden');
          saving = false;
          confirm.disabled = cancel.disabled = false;
          if (message) message.disabled = false;
          confirm.textContent = actionLabel;
          return;
        }
        const stillViewing = dialog.isConnected && button.isConnected;
        if (dialog.isConnected) ctx.closeModal();
        Promise.resolve(ctx.refreshNotifications?.()).catch(() => {});
        // A slow request must never replace a screen the person opened meanwhile.
        if (!stillViewing) return;
        const success = `${isHelpRequest(activity) ? 'Request' : 'Activity'} ${cancelling ? 'cancelled' : 'deleted'}.`;
        ctx.showToast(success);
        try { await (onDeleted ? onDeleted(activity.id) : ctx.navigate(from)); }
        catch { ctx.showToast(`${success} Reopen the list to refresh it.`); }
      };
    };
  });
}

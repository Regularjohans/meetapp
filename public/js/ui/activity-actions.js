import { escapeHtml, formatFriendlyDate } from '../constants.js';
import { store } from '../store.js';

export const SHARE_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4m0-11-6.8 4"/></svg>';
export const MAP_PIN_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z"/><circle cx="12" cy="11" r="2.2"/></svg>';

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

export function renderOpenInMapsLink(activity) {
  const url = buildMapsUrl(activity);
  if (!url) return '';
  return `<a class="btn-link inline-map-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${MAP_PIN_ICON}<span>Open in maps</span></a>`;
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

export async function shareActivity(activity, ctx) {
  if (!activity?.id) return;
  const shareUrl = window.Capacitor?.isNativePlatform?.()
    ? `https://regularjohans.github.io/wannajoin/?activity=${encodeURIComponent(activity.id)}`
    : `${window.location.origin}${window.location.pathname}?activity=${encodeURIComponent(activity.id)}`;
  const place = [activity.meeting_spot, activity.city].filter(Boolean).join(' · ');
  const when = [formatFriendlyDate(activity.activity_date), String(activity.start_time || '').slice(0, 5)].filter(Boolean).join(' ');
  const shareText = `${[activity.title, when, place].filter(Boolean).join(' · ')} — Wanna join?`;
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

export function renderActivityOwnerActions(activity, userId) {
  if (!userId || activity.creator_id !== userId) return '';
  return `<button type="button" class="btn btn-outline btn-sm" data-edit-activity="${escapeHtml(activity.id)}">Edit</button>
    <button type="button" class="btn btn-danger-outline btn-sm" data-delete-activity="${escapeHtml(activity.id)}">Delete</button>`;
}

export function bindActivityOwnerActions(container, activities, user, ctx, { from = 'explore', onDeleted } = {}) {
  const owned = id => user?.id && activities.find(activity => activity.id === id && activity.creator_id === user.id);
  container.querySelectorAll('[data-edit-activity]').forEach(button => {
    button.onclick = () => {
      if (owned(button.dataset.editActivity)) ctx.navigate('post', { activityId: button.dataset.editActivity, from });
    };
  });
  container.querySelectorAll('[data-delete-activity]').forEach(button => {
    button.onclick = () => {
      const activity = owned(button.dataset.deleteActivity);
      if (!activity || !button.isConnected) return;
      ctx.showModal(`<div class="stack-md" id="delete-activity-dialog">
        <h3 class="modal-title">Delete activity?</h3>
        <p class="compact-copy">This removes the activity from Activities and Meetups. Shared posts stay in Posts.</p>
        <p class="card-danger compact-copy hidden" role="alert" data-delete-error></p>
        <div class="row-wrap">
          <button type="button" class="btn btn-outline" data-delete-cancel>Cancel</button>
          <button type="button" class="btn btn-danger" data-delete-confirm>Delete activity</button>
        </div>
      </div>`);
      const dialog = document.getElementById('delete-activity-dialog');
      const confirm = dialog.querySelector('[data-delete-confirm]');
      const cancel = dialog.querySelector('[data-delete-cancel]');
      const error = dialog.querySelector('[data-delete-error]');
      cancel.onclick = ctx.closeModal;
      let deleting = false;
      confirm.onclick = async () => {
        if (deleting) return;
        deleting = true;
        confirm.disabled = cancel.disabled = true;
        confirm.textContent = 'Deleting…';
        error.classList.add('hidden');
        try {
          await store.deleteActivity(activity.id);
        } catch (err) {
          if (!dialog.isConnected) return;
          error.textContent = err.message || 'Could not delete the activity. Try again.';
          error.classList.remove('hidden');
          deleting = false;
          confirm.disabled = cancel.disabled = false;
          confirm.textContent = 'Delete activity';
          return;
        }
        if (dialog.isConnected) ctx.closeModal();
        Promise.resolve(ctx.refreshNotifications?.()).catch(() => {});
        // A slow request must never replace a screen the person opened meanwhile.
        if (!button.isConnected) return;
        ctx.showToast('Activity deleted.');
        try { await (onDeleted ? onDeleted(activity.id) : ctx.navigate(from)); }
        catch { ctx.showToast('Activity deleted. Reopen the list to refresh it.'); }
      };
    };
  });
}

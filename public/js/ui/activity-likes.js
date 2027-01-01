import { escapeHtml } from '../constants.js';
import { store } from '../store.js';

const heart = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg>`;

function count(activity) { return Math.max(0, Number(activity.like_count) || 0); }
function label(activity) { return `${activity.liked_by_me ? 'Unlike' : 'Like'} ${activity.title}. ${count(activity)} ${count(activity) === 1 ? 'like' : 'likes'}`; }

export function renderActivityLike(activity) {
  return `<button type="button" class="activity-like" data-like-activity="${escapeHtml(activity.id)}" aria-pressed="${Boolean(activity.liked_by_me)}" aria-label="${escapeHtml(label(activity))}">${heart}<span>${count(activity)}</span></button>`;
}

export function bindActivityLike(button, activity, user, ctx, { from = 'explore', onChange } = {}) {
  if (!button) return;
  let pending = false;
  button.onclick = async event => {
    event.preventDefault();
    event.stopPropagation();
    if (!user) { ctx.requireAuth('comments', { activityId: activity.id, from }); return; }
    if (pending || button.disabled) return;
    pending = true;
    button.setAttribute('aria-disabled', 'true');
    button.setAttribute('aria-busy', 'true');
    try {
      const liked = !activity.liked_by_me;
      const result = await store.setActivityLiked(activity.id, liked);
      activity.liked_by_me = result.liked_by_me;
      activity.like_count = result.like_count;
      button.innerHTML = `${heart}<span>${count(activity)}</span>`;
      button.setAttribute('aria-pressed', String(Boolean(activity.liked_by_me)));
      button.setAttribute('aria-label', label(activity));
      if (liked && activity.liked_by_me) Promise.resolve(ctx.onJoined?.()).catch(() => {});
      await onChange?.(activity);
    } catch (err) { ctx.showToast(err.message || 'Could not change your like. Try again.', true); }
    finally {
      pending = false;
      button.removeAttribute('aria-disabled');
      button.removeAttribute('aria-busy');
    }
  };
}

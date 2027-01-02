import { escapeHtml } from '../constants.js';
import { store } from '../store.js';

const COLOR_KEY = 'wannajoin_like_hues_v1';
const likeHues = new Map();
try {
  const saved = JSON.parse(globalThis.localStorage?.getItem(COLOR_KEY) || '[]');
  if (Array.isArray(saved)) {
    for (const entry of saved.slice(-256)) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && Number.isInteger(entry[1]) && entry[1] >= 0 && entry[1] < 360) {
        likeHues.set(entry[0], entry[1]);
      }
    }
  }
} catch { /* Color memory is optional; actual likes still come from the store. */ }

export function getLikeHeartColor(key, fresh = false) {
  const id = String(key);
  const previous = likeHues.get(id);
  if (fresh || previous === undefined) {
    // Re-liking picks a visibly different hue; first likes span the full spectrum.
    const hue = previous === undefined ? Math.floor(Math.random() * 360)
      : (previous + 45 + Math.floor(Math.random() * 271)) % 360;
    likeHues.delete(id);
    likeHues.set(id, hue);
    if (likeHues.size > 256) likeHues.delete(likeHues.keys().next().value);
    try { globalThis.localStorage?.setItem(COLOR_KEY, JSON.stringify([...likeHues])); }
    catch { /* Keep the color stable in memory if browser storage is unavailable. */ }
  }
  return `hsl(${likeHues.get(id)} 72% 32%)`;
}

function heartColor(activity, fresh = false) {
  return getLikeHeartColor(activity.id, fresh);
}

const heartSvg = (key, liked) => `<svg viewBox="0 0 24 24" aria-hidden="true"${liked ? ` style="--like-heart-color:${getLikeHeartColor(key)}"` : ''}><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" /></svg>`;
const heart = activity => heartSvg(activity.id, Boolean(activity.liked_by_me));

function count(item) { return Math.max(0, Number(item.like_count) || 0); }
function label(activity) { return `${activity.liked_by_me ? 'Unlike' : 'Like'} ${activity.title}. ${count(activity)} ${count(activity) === 1 ? 'like' : 'likes'}`; }
function postLikeLabel(post) { return `${post.liked_by_me ? 'Unlike' : 'Like'} post by ${post.author_name || 'Member'}. ${count(post)} ${count(post) === 1 ? 'like' : 'likes'}`; }

export function renderActivityLike(activity) {
  return `<button type="button" class="activity-like" data-like-activity="${escapeHtml(activity.id)}" aria-pressed="${Boolean(activity.liked_by_me)}" aria-label="${escapeHtml(label(activity))}">${heart(activity)}<span>${count(activity)}</span></button>`;
}

export function renderPostLike(post) {
  const id = String(post.id);
  return `<button type="button" class="activity-like" data-like-post="${escapeHtml(id)}" aria-pressed="${Boolean(post.liked_by_me)}" aria-label="${escapeHtml(postLikeLabel(post))}">${heartSvg(`post:${id}`, Boolean(post.liked_by_me))}<span>${count(post)}</span></button>`;
}

export function bindPostLike(button, post, user, ctx) {
  if (!button) return;
  let pending = false;
  const key = `post:${post.id}`;
  button.onclick = async event => {
    event.preventDefault();
    event.stopPropagation();
    if (!user) { ctx.requireAuth('feed', { postId: post.id }); return; }
    if (pending || button.disabled) return;
    pending = true;
    button.setAttribute('aria-disabled', 'true');
    button.setAttribute('aria-busy', 'true');
    try {
      const liked = !post.liked_by_me;
      const result = await store.setPostLiked(post.id, liked);
      post.liked_by_me = result.liked_by_me;
      post.like_count = result.like_count;
      if (liked && post.liked_by_me) getLikeHeartColor(key, true);
      button.innerHTML = `${heartSvg(key, Boolean(post.liked_by_me))}<span>${count(post)}</span>`;
      button.setAttribute('aria-pressed', String(Boolean(post.liked_by_me)));
      button.setAttribute('aria-label', postLikeLabel(post));
    } catch (err) { ctx.showToast(err.message || 'Could not change your like. Try again.', true); }
    finally {
      pending = false;
      button.removeAttribute('aria-disabled');
      button.removeAttribute('aria-busy');
    }
  };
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
      if (liked && activity.liked_by_me) heartColor(activity, true);
      button.innerHTML = `${heart(activity)}<span>${count(activity)}</span>`;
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

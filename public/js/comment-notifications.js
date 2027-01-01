import { store } from './store.js';
import { escapeHtml } from './constants.js';

export function createCommentNotifications({ navigate, showToast, currentActivity }) {
  let notifications = [], known = null, userId = null, stopped = true, loading = false;
  let unsubscribe = () => {}, interval = null, generation = 0, pending = false;
  let startRequest = 0, destroyed = false;
  const isPost = note => ['post_published', 'post_approval_requested'].includes(note.kind);
  const open = note => isPost(note)
    ? navigate('feed', { postId: note.post_id })
    : navigate('comments', { activityId: note.activity_id, from: 'active', focusComments: !note.kind || note.kind === 'comment' });
  const engagement = note => note.kind === 'activity_liked' ? 'liked' : note.kind === 'activity_joined' ? 'joined' : null;
  const body = note => note.kind === 'activity_updated' ? (note.summary || note.body || 'Activity details updated') : (note.body || 'New comment');
  const AVATAR_TONES = ['green', 'teal', 'amber', 'blue', 'plum', 'brown'];
  const renderNoticeAvatar = (name) => {
    const label = String(name || 'W').trim();
    const initial = label ? label.charAt(0).toUpperCase() : 'W';
    let hash = 0;
    for (let i = 0; i < label.length; i++) hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
    const tone = AVATAR_TONES[hash % AVATAR_TONES.length];
    return `<span class="mini-avatar mini-avatar-sm avatar-tone-${tone}" aria-hidden="true">${escapeHtml(initial)}</span>`;
  };
  const noticeLabel = (note) => engagement(note)
    ? (note.kind === 'activity_liked' ? 'Liked' : 'Joined')
    : note.kind === 'activity_updated' ? 'Updated'
      : note.kind === 'activity_created' ? 'New activity'
        : note.kind === 'post_published' ? 'New post'
          : note.kind === 'post_approval_requested' ? 'Approval'
            : 'Comment';
  const line = note => engagement(note)
    ? `${note.actor_name || 'Someone'} ${engagement(note)} your activity.`
    : note.kind === 'activity_created' ? `${note.actor_name || 'Someone'} posted a new activity.`
      : note.kind === 'post_published' ? `${note.actor_name || 'Someone'} shared a new post.`
        : note.kind === 'post_approval_requested' ? `${note.actor_name || 'Someone'} wants your approval for a post.`
    : `${note.actor_name || 'Someone'}: ${body(note)}`;

  function paint() {
    const unread = notifications.filter(n => !n.read_at);
    const badge = document.getElementById('active-tab-dot');
    if (badge) {
      badge.textContent = unread.length > 99 ? '99+' : String(unread.length);
      badge.classList.toggle('hidden', !unread.length);
      badge.closest('button')?.setAttribute('aria-label', unread.length ? `Meetups, ${unread.length} unread updates` : 'Meetups');
    }
    const byActivity = new Map();
    const commentsByActivity = new Map();
    for (const note of unread) {
      const key = isPost(note) ? `post:${note.post_id}` : note.activity_id;
      const group = byActivity.get(key) || { latest: note, count: 0 };
      group.count++;
      byActivity.set(key, group);
      if (!note.kind || note.kind === 'comment') {
        commentsByActivity.set(note.activity_id, (commentsByActivity.get(note.activity_id) || 0) + 1);
      }
    }
    document.querySelectorAll('[data-conversation-unread]').forEach(el => {
      const count = commentsByActivity.get(el.dataset.conversationUnread) || 0;
      el.textContent = `${count > 99 ? '99+' : count} new`;
      el.setAttribute('aria-label', `${count} unread comment${count === 1 ? '' : 's'}`);
      el.classList.toggle('hidden', !count);
    });
    document.querySelectorAll('[data-comment-count]').forEach(el => {
      const count = byActivity.get(el.dataset.commentCount)?.count || 0;
      el.textContent = count > 99 ? '99+' : String(count);
      el.classList.toggle('hidden', !count);
    });
    document.querySelectorAll('[data-comment-badge]').forEach(el => {
      if (!el.dataset?.commentBadge) return;
      const count = byActivity.get(el.dataset.commentBadge)?.count || 0;
      el.textContent = count === 1 ? '1 update' : `${count > 99 ? '99+' : count} updates`;
      el.classList.toggle('hidden', !count);
    });
    const list = document.getElementById('meetup-notices');
    if (list) {
      list.innerHTML = [...byActivity].map(([id, { latest, count }]) => `
        <button type="button" class="card-soft notification-row" data-notification-activity="${escapeHtml(id)}">
          ${renderNoticeAvatar(latest.actor_name || latest.activity_title || 'W')}
          <span class="notification-row-body">
            <span class="notification-row-head">
              <strong>${escapeHtml(latest.activity_title || 'Activity')}</strong>
              <span class="notification-new-badge">${count > 1 ? `${count} new` : escapeHtml(noticeLabel(latest))}</span>
            </span>
            <span class="notification-row-text">${escapeHtml(line(latest))}</span>
          </span>
          <span class="notification-row-chevron" aria-hidden="true">›</span>
        </button>`).join('');
      list.querySelectorAll('[data-notification-activity]').forEach(button => {
        button.onclick = () => open(byActivity.get(button.dataset.notificationActivity).latest);
      });
    }
  }

  async function refresh() {
    if (stopped) { paint(); return; }
    if (loading) { pending = true; return; }
    loading = true;
    const version = generation;
    try {
      const next = await store.listNotifications();
      if (stopped || version !== generation) return;
      const fresh = known ? next.filter(n => !n.read_at && !known.has(n.id)) : [];
      notifications = next;
      known = new Set(next.map(n => n.id));
      paint();
      const notice = fresh.find(n => isPost(n) || n.activity_id !== currentActivity());
      if (notice && !document.hidden) {
        const message = notice.kind === 'activity_updated'
          ? `${notice.activity_title || 'Your activity'}: ${body(notice)}`
          : engagement(notice) ? `${notice.actor_name || 'Someone'} ${engagement(notice)} ${notice.activity_title || 'your activity'}`
            : notice.kind === 'activity_created' ? `${notice.actor_name || 'Someone'} posted ${notice.activity_title || 'a new activity'}`
              : notice.kind === 'post_published' ? `${notice.actor_name || 'Someone'} shared a new post`
                : notice.kind === 'post_approval_requested' ? `${notice.actor_name || 'Someone'} wants your approval for a post`
          : `${notice.actor_name || 'Someone'} commented on ${notice.activity_title || 'your activity'}`;
        showToast(message, false, () => open(notice));
      }
    } catch { /* Saved notifications are fetched again when the connection returns. */ }
    finally {
      if (version === generation) {
        loading = false;
        if (pending) { pending = false; refresh(); }
      }
    }
  }

  function reset() {
    stopped = true; generation++; loading = false; pending = false;
    unsubscribe(); unsubscribe = () => {};
    clearInterval(interval); interval = null;
    notifications = []; known = null; userId = null;
    paint();
  }
  function stop() {
    startRequest++;
    reset();
  }
  async function start() {
    if (destroyed) return;
    const request = ++startRequest;
    const user = await store.getSessionUser();
    if (request !== startRequest || destroyed) return;
    if (!user) { stop(); return; }
    if (!stopped && userId === user.id) { await refresh(); return; }
    reset(); stopped = false; userId = user.id;
    const version = generation;
    try {
      const cleanup = await store.subscribeNotifications(refresh);
      if (stopped || generation !== version) { cleanup?.(); return; }
      unsubscribe = cleanup || (() => {});
      await refresh();
      if (!stopped && generation === version) {
        interval = setInterval(() => { if (!document.hidden) refresh(); }, 15000);
      }
    } catch (error) {
      if (generation === version) reset();
      throw error;
    }
  }
  const visible = () => { if (!document.hidden) refresh(); };
  document.addEventListener('visibilitychange', visible);
  return { start, refresh, paint, stop, destroy() { destroyed = true; stop(); document.removeEventListener('visibilitychange', visible); } };
}

import { store } from './store.js';
import { escapeHtml } from './constants.js';

export function createCommentNotifications({ navigate, showToast, currentActivity }) {
  let notifications = [], known = null, userId = null, stopped = true, loading = false;
  let unsubscribe = () => {}, interval = null, generation = 0, pending = false;
  let startRequest = 0, destroyed = false;
  const open = (id, kind) => navigate('comments', { activityId: id, from: 'active', focusComments: kind !== 'activity_updated' });
  const body = note => note.kind === 'activity_updated' ? (note.summary || note.body || 'Activity details updated') : (note.body || 'New comment');

  function paint() {
    const unread = notifications.filter(n => !n.read_at);
    const badge = document.getElementById('active-tab-dot');
    if (badge) {
      badge.textContent = unread.length > 99 ? '99+' : String(unread.length);
      badge.classList.toggle('hidden', !unread.length);
      badge.closest('button')?.setAttribute('aria-label', unread.length ? `Meetups, ${unread.length} unread updates` : 'Meetups');
    }
    const byActivity = new Map();
    for (const note of unread) {
      const group = byActivity.get(note.activity_id) || { latest: note, count: 0 };
      group.count++;
      byActivity.set(note.activity_id, group);
    }
    document.querySelectorAll('[data-comment-count]').forEach(el => {
      const count = byActivity.get(el.dataset.commentCount)?.count || 0;
      el.textContent = count > 99 ? '99+' : String(count);
      el.classList.toggle('hidden', !count);
    });
    const list = document.getElementById('meetup-notices');
    if (list) {
      list.innerHTML = [...byActivity].map(([id, { latest, count }]) => `
        <button type="button" class="card-soft notification-row" data-notification-activity="${escapeHtml(id)}">
          <strong>${escapeHtml(latest.activity_title || 'Activity')} · ${count} new</strong>
          <span>${escapeHtml(latest.actor_name || 'Someone')}: ${escapeHtml(body(latest))}</span>
        </button>`).join('');
      list.querySelectorAll('[data-notification-activity]').forEach(button => {
        button.onclick = () => open(button.dataset.notificationActivity, byActivity.get(button.dataset.notificationActivity)?.latest.kind);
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
      const notice = fresh.find(n => n.activity_id !== currentActivity());
      if (notice && !document.hidden) {
        const message = notice.kind === 'activity_updated'
          ? `${notice.activity_title || 'Your activity'}: ${body(notice)}`
          : `${notice.actor_name || 'Someone'} commented on ${notice.activity_title || 'your activity'}`;
        showToast(message, false, () => open(notice.activity_id, notice.kind));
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

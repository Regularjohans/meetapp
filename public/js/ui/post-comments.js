import { escapeHtml, uuid } from '../constants.js';
import { store } from '../store.js';
import { openModerationModal } from './moderation-modal.js';
import { renderAvatar } from './activity-actions.js';

const PAGE_SIZE = 50;
const MORE_ICON = '<svg class="icon-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';

// Fetch only when opened; keep each post's draft while its comments are collapsed.
export function bindPostComments(card, post, user, ctx) {
  const toggle = card.querySelector('[data-post-comment]');
  const panel = card.querySelector('[data-post-comments]');
  if (!toggle || !panel) return;
  let rows = [], loading = false, sending = false, clientId = uuid();
  panel.innerHTML = `<button type="button" class="btn-link hidden" data-comments-earlier>Earlier comments</button>
    <div class="stack-sm" data-comments-list></div>
    <div class="stack-sm hidden" data-comments-load-error><p class="comments-error compact-copy" role="alert"></p>
      <button type="button" class="btn-link" data-comments-retry>Try again</button></div>
    <form class="stack-sm" data-comment-form>
      <label class="sr-only" for="post-comment-${escapeHtml(post.id)}">Add a comment</label>
      <div class="comment-composer-row">
        <textarea class="textarea" id="post-comment-${escapeHtml(post.id)}" name="body" rows="1" maxlength="2000" required placeholder="Add a comment…"></textarea>
        <button type="submit" class="btn btn-primary btn-sm comment-send-btn">Send</button>
      </div>
      <p class="comments-error compact-copy hidden" role="alert" data-comment-send-error></p>
    </form>`;
  const list = panel.querySelector('[data-comments-list]');
  const earlier = panel.querySelector('[data-comments-earlier]');
  const loadError = panel.querySelector('[data-comments-load-error]');
  const form = panel.querySelector('form');
  const composer = form.elements.body;
  const send = form.querySelector('[type="submit"]');
  const sendError = panel.querySelector('[data-comment-send-error]');
  const current = () => card.isConnected && panel.isConnected;
  const syncToggleLabel = () => {
    const count = rows.length;
    toggle.textContent = count ? `Comment · ${count}` : 'Comment';
  };
  const syncComposerHeight = () => {
    composer.style.height = 'auto';
    composer.style.height = `${Math.min(composer.scrollHeight, 110)}px`;
  };
  const merge = incoming => [...new Map([...rows, ...incoming].map(row => [row.id, row])).values()]
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));

  function renderRows() {
    list.innerHTML = rows.length ? rows.map(row => {
      const time = new Date(row.created_at);
      const label = Number.isFinite(time.getTime()) ? time.toLocaleString(undefined,
        { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      const isOwn = row.author_id === user.id;
      const isAuthor = Boolean(post.author_id && row.author_id === post.author_id);
      return `<article class="post-comment-entry stack-sm${isOwn ? ' post-comment-own' : ''}" data-comment-id="${escapeHtml(row.id)}">
        <div class="comments-header"><div class="comment-meta">${renderAvatar(row.display_name || 'Member', 'sm')}<strong>${escapeHtml(row.display_name || 'Member')}</strong>${isAuthor ? '<span class="joined-host-tag">Author</span>' : ''}
          <time class="hint" datetime="${escapeHtml(row.created_at)}">${escapeHtml(label)}</time></div>
          <details class="comment-menu"><summary aria-label="Comment options for ${escapeHtml(row.display_name || 'Member')}">${MORE_ICON}</summary>
            <div class="comment-actions">${isOwn
              ? `<button type="button" class="btn-link" data-comment-remove="${escapeHtml(row.id)}">Remove</button>`
              : `<button type="button" class="btn-link" data-comment-report="${escapeHtml(row.id)}">Report / Block</button>`}</div>
          </details></div><p class="comment-body">${escapeHtml(row.body)}</p></article>`;
    }).join('') : '<p class="hint compact-copy">No comments yet.</p>';
    list.querySelectorAll('[data-comment-report]').forEach(button => {
      button.onclick = () => {
        const row = rows.find(item => item.id === button.dataset.commentReport);
        openModerationModal(ctx, { targetType: 'post_comment', targetId: row.id, targetLabel: 'comment',
          authorId: row.author_id, authorName: row.display_name,
          onDone: () => { if (current()) ctx.navigate('feed', { postId: post.id }); } });
      };
    });
    list.querySelectorAll('[data-comment-remove]').forEach(button => {
      button.onclick = () => {
        const id = button.dataset.commentRemove;
        ctx.showModal(`<div class="stack-sm" data-remove-comment-dialog><h3 class="modal-title">Remove comment?</h3>
          <p class="comments-error compact-copy hidden" role="alert"></p><div class="row-wrap">
          <button type="button" class="btn btn-outline" data-cancel>Cancel</button>
          <button type="button" class="btn btn-danger" data-confirm>Remove</button></div></div>`);
        const dialog = document.querySelector('[data-remove-comment-dialog]');
        dialog.querySelector('[data-cancel]').onclick = () => ctx.closeModal();
        const confirm = dialog.querySelector('[data-confirm]');
        confirm.onclick = async () => {
          if (confirm.disabled) return;
          confirm.disabled = true;
          try {
            await store.deletePostComment(id);
            if (dialog.isConnected) ctx.closeModal();
            if (!current()) return;
            rows = rows.filter(row => row.id !== id); renderRows(); syncToggleLabel();
          } catch (error) {
            if (!dialog.isConnected) return;
            const message = dialog.querySelector('[role="alert"]');
            message.textContent = error.message || 'Could not remove comment. Try again.';
            message.classList.remove('hidden'); confirm.disabled = false;
          }
        };
      };
    });
  }

  async function loadComments(older = false) {
    if (!current() || loading || sending) return;
    loading = true; earlier.disabled = send.disabled = true;
    list.setAttribute('aria-busy', 'true'); loadError.classList.add('hidden');
    if (!rows.length) list.innerHTML = '<p class="hint compact-copy">Loading comments…</p>';
    try {
      const before = older && rows[0] ? { created_at: rows[0].created_at, id: rows[0].id } : undefined;
      const incoming = await store.listPostComments(post.id, { before, limit: PAGE_SIZE });
      if (!current()) return;
      if (!older) rows = [];
      rows = merge(incoming); renderRows(); syncToggleLabel();
      earlier.classList.toggle('hidden', incoming.length < PAGE_SIZE);
    } catch (error) {
      if (!current()) return;
      if (!rows.length) list.innerHTML = '';
      loadError.querySelector('[role="alert"]').textContent = error.message || 'Could not load comments.';
      loadError.classList.remove('hidden');
    } finally {
      loading = false;
      if (current()) { earlier.disabled = send.disabled = false; list.setAttribute('aria-busy', 'false'); }
    }
  }
  earlier.onclick = () => loadComments(true);
  panel.querySelector('[data-comments-retry]').onclick = () => loadComments();
  toggle.onclick = () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open)); panel.classList.toggle('hidden', !open);
    if (open) loadComments();
  };
  composer.oninput = () => { clientId = uuid(); syncComposerHeight(); sendError.classList.add('hidden'); };
  form.onsubmit = async event => {
    event.preventDefault();
    const body = composer.value.trim();
    if (!body || sending || loading) return;
    sending = true; send.disabled = true; send.textContent = 'Sending…'; sendError.classList.add('hidden');
    try {
      const added = await store.addPostComment(post.id, body, clientId);
      if (!current()) return;
      rows = merge([added]); renderRows(); syncToggleLabel();
      if (composer.value.trim() === body) { composer.value = ''; syncComposerHeight(); clientId = uuid(); }
    } catch (error) {
      if (!current()) return;
      sendError.textContent = error.message || 'Could not send. Try again.'; sendError.classList.remove('hidden');
    } finally {
      sending = false;
      if (current()) { send.disabled = false; send.textContent = 'Send'; }
    }
  };
}

import { escapeHtml, formatFriendlyDate } from '../constants.js';
import { store } from '../store.js';
import { getCategoryTone } from '../categories.js';
import { openModerationModal } from './moderation-modal.js';
import { bindPostComments } from './post-comments.js';
import { getAreaFilter, matchesAreaFilter, describeAreaFilter } from '../distance-filter.js';

export async function renderFeed(container, ctx) {
  // Capture the read cutoff before loading the posts; a later publication stays unread.
  const notices = await store.listNotifications().catch(() => []);
  const [moments, user, profile] = await Promise.all([
    store.listPublicMoments(),
    store.getSessionUser(),
    store.getProfile().catch(() => null),
  ]);
  const areaFilter = getAreaFilter();

  const focusedId = ctx.params?.postId;
  const pending = moments.filter(m => !m.is_published && user &&
    (m.author_id === user.id || (m.participant_ids || []).includes(user.id))).sort((a, b) =>
      Number(b.id === focusedId) - Number(a.id === focusedId) ||
      Number(needsApproval(b, user.id)) - Number(needsApproval(a, user.id)));
  const published = moments
    .filter(m => m.is_published && matchesAreaFilter(m, areaFilter, profile?.home_city))
    .sort((a, b) => (b.published_at || b.created_at || '').localeCompare(a.published_at || a.created_at || ''));

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Posts</h1>
      <p class="section-sub">
        Experiences from people who met through an activity.
      </p>
    </div>

    <button type="button" id="share-experience" class="btn btn-outline">Share an experience</button>
    ${areaFilter.radiusKm ? `<div class="row-between"><span class="hint compact-copy">${escapeHtml(describeAreaFilter(areaFilter, profile?.home_city))}</span><button type="button" class="btn-link" id="feed-area-settings">Area settings</button></div>` : ''}
    ${focusedId && !moments.some(m => m.id === focusedId) ? '<p class="card compact-copy">This post is no longer available.</p>' : ''}

    ${
      pending.length > 0
        ? `
      <details class="disclosure card" id="pending-posts" ${pending.some(m => m.id === focusedId || needsApproval(m, user.id)) ? 'open' : ''}>
      <summary>Post approvals (${pending.length})</summary>
      <div class="stack-md disclosure-body">
        ${pending.map((m) => renderPendingMoment(m, user?.id, m.id === focusedId || needsApproval(m, user?.id))).join('')}
      </div></details>`
        : ''
    }

    <div class="stack-md" id="published-posts">
      ${
        published.length === 0
          ? pending.length ? '' : `<div class="card empty-state">No posts yet. Complete a meetup, then share your experience.</div>`
          : published.map((m) => renderPublishedMoment(m, user?.id, m.id === focusedId)).join('')
      }
    </div>
  `;

  container.querySelector('#share-experience').onclick = async () => {
    if (!user && !store.isDemoMode()) {
      ctx.requireAuth('active');
      return;
    }
    await ctx.navigate('active');
    document.getElementById('meetup-history')?.scrollIntoView({ block: 'start' });
  };
  const feedAreaBtn = container.querySelector('#feed-area-settings');
  if (feedAreaBtn) feedAreaBtn.onclick = () => ctx.navigate('me', { openSection: 'area' });

  const saving = new Set();
  const saveDecision = async (post, action, reflection) => {
    const card = [...container.querySelectorAll('[data-post-id]')].find(el => el.dataset.postId === post.id);
    if (!card?.isConnected || saving.has(post.id)) return;
    saving.add(post.id);
    const buttons = [...card.querySelectorAll('button')];
    const errorBox = card.querySelector('[data-post-error]');
    const reload = card.querySelector('[data-reload-post]');
    buttons.forEach(button => { button.disabled = true; });
    errorBox.classList.add('hidden');
    let saved = false;
    try {
      const result = action === 'approve'
        ? await store.approvePublicMoment(post.id, post.content_revision)
        : action === 'decline'
          ? await store.declinePublicMoment(post.id, post.content_revision)
          : await store.updatePublicMoment(post.id, { reflection }, post.content_revision);
      saved = true;
      if (!card.isConnected) return;
      ctx.showToast(action === 'decline' ? 'Declined. The post will stay private.' : action === 'edit' ?
        result?.is_published ? 'Post unchanged.' : 'Post updated. Waiting for approval.' :
        result?.is_published ? 'Everyone approved. The post is now published.' : 'Approved. Waiting for everyone else.');
      await renderFeed(container, { ...ctx, params: { ...ctx.params, postId: post.id } });
    } catch (err) {
      if (!card.isConnected) return;
      const conflict = String(err.code) === '40001';
      errorBox.querySelector('[role="alert"]').textContent = saved ? 'Your response is saved. Reload to see the latest post.' : conflict
        ? 'This post changed. Reload it and review the new version before choosing.'
        : err.message || 'Could not save your response. Try again.';
      errorBox.classList.remove('hidden');
      buttons.forEach(button => { button.disabled = saved || conflict; });
      reload.classList.toggle('hidden', !(saved || conflict));
      reload.disabled = false;
    } finally { saving.delete(post.id); }
  };
  for (const post of [...pending, ...published]) {
    const card = [...container.querySelectorAll('[data-post-id]')].find(el => el.dataset.postId === post.id);
    card.querySelector('[data-approve-moment]')?.addEventListener('click', () => saveDecision(post, 'approve'));
    card.querySelector('[data-decline-moment]')?.addEventListener('click', () => saveDecision(post, 'decline'));
    card.querySelector('[data-reload-post]')?.addEventListener('click', () => ctx.navigate('feed', { postId: post.id }));
    const editForm = card.querySelector('[data-edit-post-form]');
    const editButton = card.querySelector('[data-edit-post]');
    if (editForm) {
      const preview = card.querySelector('[data-post-preview]');
      const toggleEditor = editing => {
        editForm.classList.toggle('hidden', !editing);
        preview.classList.toggle('hidden', editing);
        card.querySelector('[data-post-actions]')?.classList.toggle('hidden', editing);
        card.querySelector('[data-post-comment-area]')?.classList.toggle('hidden', editing);
        if (editing) editForm.elements.reflection.focus();
      };
      editButton.onclick = () => toggleEditor(true);
      card.querySelector('[data-cancel-post-edit]').onclick = () => {
        editForm.elements.reflection.value = post.reflection || '';
        toggleEditor(false);
      };
      editForm.onsubmit = event => {
        event.preventDefault();
        if (editForm.checkValidity()) saveDecision(post, 'edit', editForm.elements.reflection.value);
      };
    }
    if (post.is_published && user) bindPostComments(card, post, user, ctx);
  }

  container.querySelectorAll('[data-sim-consent]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await store.simulatePartnerApproval(btn.getAttribute('data-sim-consent'));
        ctx.showToast('Mutual consent complete! Your story is published.');
        await renderFeed(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Could not simulate partner consent.', true);
        btn.disabled = false;
      }
    });
  });

  container.querySelectorAll('[data-mod-moment]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-mod-moment');
      const moment = published.find((item) => item.id === id);
      if (!moment) return;
      openModerationModal(ctx, {
        targetType: 'moment',
        targetId: moment.id,
        targetLabel: 'reflection',
        authorId: moment.author_id,
        authorName: moment.author_name || moment.participant_names?.[0] || 'author',
        onDone: () => renderFeed(container, ctx),
      });
    });
  });

  container.querySelectorAll('[data-remove-post]').forEach(button => {
    button.onclick = () => {
      const post = moments.find(item => item.id === button.dataset.removePost && item.author_id === user?.id);
      const card = button.closest('[data-post-id]');
      if (!post || !card?.isConnected) return;
      ctx.showModal(`<div class="stack-md" id="remove-post-dialog">
        <h3 class="modal-title">Delete post?</h3>
        <p class="compact-copy">This deletes the post for everyone.</p>
        <p class="card-danger compact-copy hidden" role="alert" data-remove-error></p>
        <div class="row-wrap">
          <button type="button" class="btn btn-outline" data-remove-cancel>Cancel</button>
          <button type="button" class="btn btn-danger" data-remove-confirm>Delete post</button>
        </div>
      </div>`);
      const dialog = document.getElementById('remove-post-dialog');
      const confirm = dialog.querySelector('[data-remove-confirm]');
      const cancel = dialog.querySelector('[data-remove-cancel]');
      const error = dialog.querySelector('[data-remove-error]');
      cancel.onclick = () => ctx.closeModal();
      confirm.onclick = async () => {
        if (confirm.disabled) return;
        confirm.disabled = cancel.disabled = true;
        confirm.textContent = 'Deleting…';
        error.classList.add('hidden');
        try {
          await store.deletePublicMoment(post.id);
          if (dialog.isConnected) ctx.closeModal();
          // Navigation may have replaced this card while the request was pending.
          if (!card.isConnected) return;
          card.remove();
          const pendingIndex = pending.findIndex(item => item.id === post.id);
          if (pendingIndex !== -1) pending.splice(pendingIndex, 1);
          const approvals = container.querySelector('#pending-posts');
          if (!pending.length) approvals?.remove();
          else if (approvals) approvals.querySelector('summary').textContent = `Post approvals (${pending.length})`;
          const list = container.querySelector('#published-posts');
          if (list && !list.children.length && !pending.length) {
            list.innerHTML = '<div class="card empty-state">No posts yet. Complete a meetup, then share your experience.</div>';
          }
          ctx.showToast('Post deleted.');
          ctx.refreshNotifications?.();
        } catch (err) {
          if (!dialog.isConnected) return;
          error.textContent = err.message || 'Could not delete the post. Try again.';
          error.classList.remove('hidden');
          confirm.disabled = cancel.disabled = false;
          confirm.textContent = 'Delete post';
        }
      };
    };
  });

  const reads = new Set();
  const markDisplayedRead = async (kind, displayed, method, revisions) => {
    if (!user || document.hidden) return;
    const cutoffs = new Map();
    for (const notice of notices) {
      if (notice.kind !== kind || notice.read_at || !displayed.has(notice.post_id)) continue;
      if (revisions && notice.event_id !== revisions.get(notice.post_id)) continue;
      if ((notice.created_at || '') > (cutoffs.get(notice.post_id) || '')) cutoffs.set(notice.post_id, notice.created_at);
    }
    const unread = [...cutoffs].filter(([postId, through]) => !reads.has(`${kind}:${postId}:${through}`));
    if (unread.length) {
      await Promise.allSettled(unread.map(async ([postId, through]) => {
        const key = `${kind}:${postId}:${through}`;
        reads.add(key);
        try { await store[method](postId, through); }
        catch (error) { reads.delete(key); throw error; }
      }));
      ctx.refreshNotifications?.();
    }
  };
  const approvals = container.querySelector('#pending-posts');
  const expandedPostIds = selector => new Set(Array.from(container.querySelectorAll(selector)).map(card => card.dataset.postId));
  const markApprovalsRead = () => approvals?.open
    ? markDisplayedRead('post_approval_requested', expandedPostIds('#pending-posts [data-post-id][open]'), 'markPostApprovalRequestsRead',
      new Map(pending.map(post => [post.id, post.content_revision]))) : Promise.resolve();
  const markPublishedRead = () => markDisplayedRead('post_published',
    expandedPostIds('#published-posts [data-post-id][open]'), 'markPostNotificationsRead');
  approvals?.addEventListener('toggle', () => { if (approvals.isConnected) markApprovalsRead(); });
  container.querySelectorAll('[data-post-id]').forEach(card => card.addEventListener('toggle', () => {
    if (!card.isConnected || !card.open) return;
    if (card.closest('#pending-posts')) markApprovalsRead();
    else markPublishedRead();
  }));
  await Promise.all([
    markPublishedRead(),
    markApprovalsRead(),
  ]);
}

function needsApproval(post, userId) {
  return Boolean(userId && post.author_id !== userId && (post.participant_ids || []).includes(userId) &&
    !(post.approved_by || []).includes(userId) && !(post.declined_by || []).length);
}

function renderPendingMoment(m, userId, expanded) {
  const isOwner = userId === m.author_id;
  const iApproved = userId ? (m.approved_by || []).includes(userId) : false;
  const declined = m.declined_by || [];
  const authorName = m.author_name || m.participant_names?.[(m.participant_ids || []).indexOf(m.author_id)] || 'Someone';
  const approvedCount = (m.approved_by || []).length;
  const neededCount = Math.max(2, (m.participant_ids || []).length);
  const status = declined.length ? 'Declined' : isOwner ? 'Waiting for approval' : iApproved ? 'Approved' : 'Needs your approval';
  const message = declined.length
    ? declined.includes(userId) ? 'You declined this post. It will stay private.' : isOwner ? 'A participant declined this post. You can edit it and ask again.' : 'A participant declined this post. It will stay private.'
    : isOwner ? 'Your post is waiting for everyone included to approve.' : iApproved ? 'You approved this post. Waiting for everyone else.'
      : `${authorName} wants to share this experience from your activity together. Is that OK?`;

  return `
    <details class="card-peach compact-card" data-post-id="${escapeHtml(m.id)}" ${expanded ? 'open' : ''}>
      <summary class="compact-card-summary">
        <h3 class="card-title">${escapeHtml(m.activity_title)}</h3>
        <p class="card-meta">${escapeHtml([formatFriendlyDate(m.activity_date), m.city].filter(Boolean).join(' · '))}</p>
        <span class="pill pill-xs ${declined.length ? 'pill-danger' : 'pill-peach'}">${status}</span>
      </summary>
      <div class="compact-card-body stack-sm">
      <p class="hint compact-copy">${approvedCount} / ${neededCount} approved</p>
      <p class="compact-copy">${escapeHtml(message)}</p>
      <div class="stack-sm" data-post-preview>
        <p class="hint compact-copy">${isOwner ? 'Your experience' : `By ${escapeHtml(authorName)}`} · ${escapeHtml(m.category || 'Other')}</p>
        ${m.reflection ? `<p class="moment-quote">“${escapeHtml(m.reflection)}”</p>` : ''}
        ${(m.participant_names || []).filter(Boolean).length ? `<p class="hint compact-copy">With ${escapeHtml(m.participant_names.filter(Boolean).join(' & '))}</p>` : ''}
      </div>
      ${needsApproval(m, userId) ? `<div class="post-decision-actions">
        <button type="button" class="btn btn-primary" data-approve-moment="${escapeHtml(m.id)}">Approve</button>
        <button type="button" class="btn btn-outline" data-decline-moment="${escapeHtml(m.id)}">Decline</button>
      </div>` : ''}
      ${isOwner ? `<div class="post-actions" data-post-actions>${renderAuthorActions(m)}</div>${renderPostEditor(m)}` : ''}
      ${renderPostError()}
        ${
          store.isDemoMode()
            ? `<button type="button" class="btn btn-peach btn-sm" data-sim-consent="${escapeHtml(m.id)}">Simulate Partner Consent (Demo)</button>`
            : ''
        }
      </div>
    </details>
  `;
}

function renderPublishedMoment(m, currentUserId, expanded) {
  const names = (m.participant_names || []).filter(Boolean);
  const isOwner = currentUserId && m.author_id === currentUserId;
  const tone = getCategoryTone(m.category || 'Other');
  return `
    <details class="card compact-card card-tone-${tone}" data-post-id="${escapeHtml(m.id)}" ${expanded ? 'open' : ''}>
      <summary class="compact-card-summary">
        <h3 class="card-title">${escapeHtml(m.activity_title)}</h3>
        <p class="card-meta">${escapeHtml([formatFriendlyDate(m.activity_date), m.city, m.author_name].filter(Boolean).join(' · '))}</p>
        <span class="pill pill-xs tone-${getCategoryTone(m.category || 'Other')}">${escapeHtml(m.category || 'Other')}</span>
      </summary>
      <div class="compact-card-body stack-sm">
      <div class="stack-sm" data-post-preview>
      ${m.reflection ? `<p class="moment-quote">“${escapeHtml(m.reflection)}”</p>` : ''}
      <div class="host-line">
        ${names.length ? `<span>With <strong class="host-name">${escapeHtml(names.join(' & '))}</strong></span>` : m.author_name ? `<span>By <strong class="host-name">${escapeHtml(m.author_name)}</strong></span>` : ''}
        <span class="pill pill-neutral">${m.location_confirmed ? "Met · location checked" : "Mutually confirmed"}</span>
      </div>
      </div>
      <div class="post-actions" data-post-actions>
        ${currentUserId ? `<button type="button" class="btn btn-outline btn-sm" data-post-comment aria-expanded="false" aria-controls="post-comments-${escapeHtml(m.id)}">Comment${m.comment_count ? ` · ${m.comment_count}` : ''}</button>` : ''}
        ${isOwner ? renderAuthorActions(m) : currentUserId ? `<button type="button" class="btn-link" data-mod-moment="${escapeHtml(m.id)}">Report / Block</button>` : ''}
      </div>
      ${isOwner ? `${renderPostEditor(m)}${renderPostError()}` : ''}
      ${currentUserId ? `<div data-post-comment-area><section class="post-comments stack-sm hidden" id="post-comments-${escapeHtml(m.id)}" aria-label="Comments" data-post-comments></section></div>` : ''}
      </div>
    </details>
  `;
}

function renderAuthorActions(post) {
  return `<button type="button" class="btn btn-outline btn-sm" data-edit-post="${escapeHtml(post.id)}">Edit</button>
    <button type="button" class="btn btn-danger-outline btn-sm" data-remove-post="${escapeHtml(post.id)}">Delete</button>`;
}

function renderPostEditor(post) {
  return `<form class="stack-sm hidden" data-edit-post-form="${escapeHtml(post.id)}">
    <label class="label" for="edit-post-${escapeHtml(post.id)}">Your experience</label>
    <textarea class="textarea" id="edit-post-${escapeHtml(post.id)}" name="reflection" maxlength="1000" required>${escapeHtml(post.reflection || '')}</textarea>
    <p class="hint compact-copy">Changes will be sent to everyone for approval again.</p>
    <div class="row-wrap"><button type="submit" class="btn btn-primary">Send for approval</button>
      <button type="button" class="btn btn-outline" data-cancel-post-edit>Cancel</button></div>
  </form>`;
}

function renderPostError() {
  return `<div class="stack-sm hidden" data-post-error><p class="card-danger compact-copy" role="alert"></p>
    <button type="button" class="btn btn-outline hidden" data-reload-post>Reload post</button></div>`;
}


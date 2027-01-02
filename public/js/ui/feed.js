import { escapeHtml, formatFriendlyDate } from '../constants.js';
import { store } from '../store.js';
import { getCardToneMeta, getCategoryTone } from '../categories.js';
import { openModerationModal } from './moderation-modal.js';
import { bindPostComments } from './post-comments.js';
import { CHAT_BUBBLE_ICON, SHARE_ICON, renderAvatar, sharePost } from './activity-actions.js';
import { getAreaFilter, matchesAreaFilter, describeAreaFilter } from '../distance-filter.js';

const PEN_ICON = '<svg class="icon-svg icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getPostDateTile(activityDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(activityDate || '').trim());
  if (!match) return { top: 'Post', bottom: '·' };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return { top: 'Post', bottom: '·' };
  }
  return { top: String(day), bottom: SHORT_MONTHS[month - 1] };
}

export function buildPlanLikeThisParams(post) {
  const cats = (Array.isArray(post?.categories) && post.categories.length
    ? post.categories
    : (post?.category ? [post.category] : [])).filter(Boolean);
  const city = String(post?.city || '').trim();
  return {
    from: 'feed',
    prefillCategories: [...cats],
    ...(city ? { prefillCity: city } : {}),
  };
}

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
  const published = moments
    .filter(m => m.is_published && matchesAreaFilter(m, areaFilter, profile?.home_city))
    .sort((a, b) => (b.published_at || b.created_at || '').localeCompare(a.published_at || a.created_at || ''));

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Posts</h1>
      <p class="section-sub">
        Experiences from activities people joined.
      </p>
    </div>

    <button type="button" id="share-experience" class="btn btn-primary btn-full inline-icon-btn">${PEN_ICON}<span>Share an experience</span></button>
    ${areaFilter.radiusKm ? `<div class="row-between"><span class="hint compact-copy">${escapeHtml(describeAreaFilter(areaFilter, profile?.home_city))}</span><button type="button" class="btn-link" id="feed-area-settings">Area settings</button></div>` : ''}
    ${focusedId && !published.some(m => m.id === focusedId) ? '<p class="card compact-copy">This post is no longer available.</p>' : ''}

    <div class="stack-md" id="published-posts">
      ${
        published.length === 0
          ? `<div class="card empty-state stack-md"><p class="compact-copy">No posts yet. Join an activity, then share your experience.</p><button type="button" class="btn btn-primary" id="feed-empty-explore">Browse activities</button></div>`
          : published.map((m) => renderPublishedMoment(m, user?.id, m.id === focusedId)).join('')
      }
    </div>
  `;

  const feedEmptyExplore = container.querySelector('#feed-empty-explore');
  if (feedEmptyExplore) feedEmptyExplore.onclick = () => ctx.navigate('explore');

  container.querySelector('#share-experience').onclick = async () => {
    if (!user && !store.isDemoMode()) {
      ctx.requireAuth('feed');
      return;
    }
    const activities = await store.listActivities().catch(() => []);
    const eligible = activities.filter(a =>
      a.my_participation &&
      !['left', 'walked_away'].includes(a.my_participation.status) &&
      a.status !== 'ended_early' &&
      !moments.some(m => m.activity_id === a.id && m.author_id === user.id)
    );
    if (!eligible.length) {
      ctx.showToast('Join or create an activity first to share an experience.');
      await ctx.navigate('explore');
      return;
    }
    const initialTone = getCardToneMeta(eligible[0]).primaryTone;
    ctx.showModal(`<div class="stack-md" id="share-post-dialog">
      <div class="share-modal-head">
        <div class="joined-modal-badge booking-time tone-${initialTone}" id="share-post-badge" aria-hidden="true">${PEN_ICON}</div>
        <h3 class="joined-modal-title">Share an experience</h3>
        <p class="joined-modal-copy">Tell others what you did — no names are shared unless they comment.</p>
      </div>
      <form id="share-post-form" class="stack-sm">
        <div class="field">
          <label class="label" for="share-post-activity">Activity</label>
          <select class="select" id="share-post-activity" name="activity_id" required>
            ${eligible.map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(`${a.title} · ${formatFriendlyDate(a.activity_date)}`)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="label" for="share-post-text">Your experience</label>
          <textarea class="textarea" id="share-post-text" name="reflection" maxlength="1000" required placeholder="Tell others what you did — what happened, and did you have fun?"></textarea>
          <div class="share-char-count" id="share-post-count">0 / 1000</div>
        </div>
        <p class="card-danger compact-copy hidden" role="alert" id="share-post-error"></p>
        <div class="joined-modal-actions">
          <button type="submit" class="btn btn-primary btn-full" id="share-post-submit">Post experience</button>
          <button type="button" class="btn btn-ghost btn-full" id="share-post-cancel">Cancel</button>
        </div>
      </form>
    </div>`);
    const dialog = document.getElementById('share-post-dialog');
    const badgeEl = dialog.querySelector('#share-post-badge');
    const activitySelect = dialog.querySelector('#share-post-activity');
    const textEl = dialog.querySelector('#share-post-text');
    const countEl = dialog.querySelector('#share-post-count');
    const form = dialog.querySelector('#share-post-form');
    const submitBtn = dialog.querySelector('#share-post-submit');
    const cancelBtn = dialog.querySelector('#share-post-cancel');
    const errorEl = dialog.querySelector('#share-post-error');
    activitySelect.addEventListener('change', () => {
      const selected = eligible.find(a => a.id === activitySelect.value);
      if (selected && badgeEl) {
        const nextTone = getCardToneMeta(selected).primaryTone;
        badgeEl.className = `joined-modal-badge booking-time tone-${nextTone}`;
      }
    });
    textEl.addEventListener('input', () => {
      if (countEl) countEl.textContent = `${textEl.value.length} / 1000`;
    });
    cancelBtn.onclick = () => ctx.closeModal();
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (submitBtn.disabled) return;
      submitBtn.disabled = cancelBtn.disabled = true;
      errorEl.classList.add('hidden');
      try {
        const post = await store.createPublicMoment(form.elements.activity_id.value, {
          reflection: form.elements.reflection.value,
        });
        if (dialog.isConnected) ctx.closeModal();
        ctx.showToast('Post published!');
        await renderFeed(container, { ...ctx, params: { ...ctx.params, postId: post.id } });
      } catch (err) {
        if (!dialog.isConnected) return;
        errorEl.textContent = err.message || 'Could not publish your post. Try again.';
        errorEl.classList.remove('hidden');
        submitBtn.disabled = cancelBtn.disabled = false;
      }
    };
  };

  const feedAreaBtn = container.querySelector('#feed-area-settings');
  if (feedAreaBtn) feedAreaBtn.onclick = () => ctx.navigate('me', { openSection: 'area' });

  const saving = new Set();
  const saveEdit = async (post, reflection) => {
    const card = [...container.querySelectorAll('[data-post-id]')].find(el => el.dataset.postId === post.id);
    if (!card?.isConnected || saving.has(post.id)) return;
    saving.add(post.id);
    const buttons = [...card.querySelectorAll('button')];
    const errorBox = card.querySelector('[data-post-error]');
    const reload = card.querySelector('[data-reload-post]');
    buttons.forEach(button => { button.disabled = true; });
    errorBox?.classList.add('hidden');
    let saved = false;
    try {
      await store.updatePublicMoment(post.id, { reflection }, post.content_revision);
      saved = true;
      if (!card.isConnected) return;
      ctx.showToast('Post updated.');
      await renderFeed(container, { ...ctx, params: { ...ctx.params, postId: post.id } });
    } catch (err) {
      if (!card.isConnected) return;
      const conflict = String(err.code) === '40001';
      if (errorBox) {
        errorBox.querySelector('[role="alert"]').textContent = saved ? 'Your changes are saved. Reload to see the latest post.' : conflict
          ? 'This post changed. Reload it before editing again.'
          : err.message || 'Could not save your changes. Try again.';
        errorBox.classList.remove('hidden');
      }
      buttons.forEach(button => { button.disabled = saved || conflict; });
      if (reload) {
        reload.classList.toggle('hidden', !(saved || conflict));
        reload.disabled = false;
      }
    } finally { saving.delete(post.id); }
  };

  for (const post of published) {
    const card = [...container.querySelectorAll('[data-post-id]')].find(el => el.dataset.postId === post.id);
    const shell = card.closest('[data-post-shell]') || card;
    card.querySelector('[data-reload-post]')?.addEventListener('click', () => ctx.navigate('feed', { postId: post.id }));
    shell.querySelector('[data-plan-like-this]')?.addEventListener('click', () => {
      ctx.navigate('post', buildPlanLikeThisParams(post));
    });
    const editForm = card.querySelector('[data-edit-post-form]');
    const editButton = card.querySelector('[data-edit-post]');
    if (editForm) {
      const toggleEditor = editing => {
        editForm.classList.toggle('hidden', !editing);
        card.querySelector('[data-post-actions]')?.classList.toggle('hidden', editing);
        shell.querySelector('[data-post-comment-area]')?.classList.toggle('hidden', editing);
        if (editing) editForm.elements.reflection.focus();
      };
      editButton.onclick = () => toggleEditor(true);
      card.querySelector('[data-cancel-post-edit]').onclick = () => {
        editForm.elements.reflection.value = post.reflection || '';
        toggleEditor(false);
      };
      editForm.onsubmit = event => {
        event.preventDefault();
        if (editForm.checkValidity()) saveEdit(post, editForm.elements.reflection.value);
      };
    }
    if (user) bindPostComments(shell, post, user, ctx);
  }

  container.querySelectorAll('[data-share-post]').forEach(btn => {
    btn.addEventListener('click', () => {
      const post = published.find(item => item.id === btn.dataset.sharePost);
      if (post) sharePost(post, ctx);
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
        authorName: moment.author_name || 'author',
        onDone: () => renderFeed(container, ctx),
      });
    });
  });

  container.querySelectorAll('[data-remove-post]').forEach(button => {
    button.onclick = () => {
      const post = published.find(item => item.id === button.dataset.removePost && item.author_id === user?.id);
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
          (card.closest('[data-post-shell]') || card).remove();
          const list = container.querySelector('#published-posts');
          if (list && !list.children.length) {
            list.innerHTML = `<div class="card empty-state stack-md"><p class="compact-copy">No posts yet. Join an activity, then share your experience.</p><button type="button" class="btn btn-primary" id="feed-empty-explore">Browse activities</button></div>`;
            list.querySelector('#feed-empty-explore')?.addEventListener('click', () => ctx.navigate('explore'));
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
  const markPublishedRead = async () => {
    if (!user || document.hidden) return;
    const displayed = new Set(Array.from(container.querySelectorAll('#published-posts [data-post-id][open]')).map(card => card.dataset.postId));
    const cutoffs = new Map();
    for (const notice of notices) {
      if (notice.kind !== 'post_published' || notice.read_at || !displayed.has(notice.post_id)) continue;
      if ((notice.created_at || '') > (cutoffs.get(notice.post_id) || '')) cutoffs.set(notice.post_id, notice.created_at);
    }
    const unread = [...cutoffs].filter(([postId, through]) => !reads.has(`post_published:${postId}:${through}`));
    if (unread.length) {
      await Promise.allSettled(unread.map(async ([postId, through]) => {
        const key = `post_published:${postId}:${through}`;
        reads.add(key);
        try { await store.markPostNotificationsRead(postId, through); }
        catch (error) { reads.delete(key); throw error; }
      }));
      ctx.refreshNotifications?.();
    }
  };
  container.querySelectorAll('[data-post-id]').forEach(card => card.addEventListener('toggle', () => {
    if (!card.isConnected || !card.open) return;
    markPublishedRead();
  }));
  await markPublishedRead();
}

function renderPublishedMoment(m, currentUserId, expanded) {
  const isOwner = currentUserId && m.author_id === currentUserId;
  const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta({ category: m.category, categories: m.categories });
  const cats = (Array.isArray(m.categories) && m.categories.length ? m.categories : [m.category || 'Other']).filter(Boolean);
  const authorName = m.author_name || 'Member';
  const dateLabel = m.activity_date ? formatFriendlyDate(m.activity_date) : '';
  const activitySub = [m.activity_title, m.city].filter(Boolean).join(' · ');
  const previewCats = cats.slice(0, 2);
  const extraCatCount = Math.max(0, cats.length - 2);
  const commentCount = Math.max(0, Number(m.comment_count || 0));
  const dateTile = getPostDateTile(m.activity_date);
  return `
    <article class="conversation-card post-card-shell" data-post-shell="${escapeHtml(m.id)}">
      <details class="card compact-card post-story-card card-tone-${primaryTone}" data-post-id="${escapeHtml(m.id)}" data-stripe-count="${stripeTones.length}" style="${stripeStyle}" ${expanded ? 'open' : ''}>
        <summary class="compact-card-summary post-story-summary">
          <div class="post-story-main">
            <div class="booking-time post-date-tile tone-${primaryTone}" aria-hidden="true">
              <span class="booking-time-start">${escapeHtml(dateTile.top)}</span>
              <span class="booking-time-end">${escapeHtml(dateTile.bottom)}</span>
            </div>
            <div class="post-story-body">
              <p class="moment-quote post-story-quote">${escapeHtml(m.reflection || m.activity_title)}</p>
              ${activitySub ? `<div class="post-activity-sub">${escapeHtml(activitySub)}</div>` : ''}
              ${previewCats.length ? `<div class="row-wrap post-summary-tags" style="gap:4px;">
                ${previewCats.map(cat => `<span class="pill pill-xs tone-${getCategoryTone(cat)}">${escapeHtml(cat)}</span>`).join('')}
                ${extraCatCount > 0 ? `<span class="card-more-tags">+${extraCatCount}</span>` : ''}
              </div>` : ''}
            </div>
          </div>
          <div class="post-card-footer">
            <span class="discovery-host">${renderAvatar(authorName, 'xs')}<strong>${escapeHtml(authorName)}</strong>${dateLabel ? `<span class="post-date-sep">· ${escapeHtml(dateLabel)}</span>` : ''}</span>
            ${currentUserId
              ? `<button type="button" class="activity-conversation-link is-compact" data-post-comment aria-expanded="false" aria-controls="post-comments-${escapeHtml(m.id)}" aria-label="Comments for ${escapeHtml(m.activity_title || authorName)}">${CHAT_BUBBLE_ICON}<span class="conversation-count" data-post-comment-count>${commentCount}</span></button>`
              : commentCount > 0
                ? `<span class="post-comment-pill" aria-label="${commentCount} comment${commentCount === 1 ? '' : 's'}">${CHAT_BUBBLE_ICON}<span>${commentCount}</span></span>`
                : ''}
          </div>
        </summary>
        <div class="compact-card-body stack-sm">
          ${cats.length ? `<div class="row-wrap card-tags">${cats.map(cat => `<span class="pill pill-xs tone-${getCategoryTone(cat)}">${escapeHtml(cat)}</span>`).join('')}</div>` : ''}
          <div class="post-actions" data-post-actions>
            <button type="button" class="btn btn-outline btn-sm" data-plan-like-this="${escapeHtml(m.id)}">Plan one like this</button>
            <button type="button" class="btn btn-outline btn-sm inline-icon-btn" data-share-post="${escapeHtml(m.id)}">${SHARE_ICON}<span>Share</span></button>
            ${isOwner ? renderAuthorActions(m) : currentUserId ? `<button type="button" class="btn-link" data-mod-moment="${escapeHtml(m.id)}">Report / Block</button>` : ''}
          </div>
          ${isOwner ? `${renderPostEditor(m)}${renderPostError()}` : ''}
        </div>
      </details>
      ${currentUserId ? `<div data-post-comment-area><section class="inline-comments-panel post-comments stack-sm hidden" id="post-comments-${escapeHtml(m.id)}" aria-label="Comments" data-post-comments></section></div>` : ''}
    </article>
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
    <div class="row-wrap"><button type="submit" class="btn btn-primary">Save changes</button>
      <button type="button" class="btn btn-outline" data-cancel-post-edit>Cancel</button></div>
  </form>`;
}

function renderPostError() {
  return `<div class="stack-sm hidden" data-post-error><p class="card-danger compact-copy" role="alert"></p>
    <button type="button" class="btn btn-outline hidden" data-reload-post>Reload post</button></div>`;
}

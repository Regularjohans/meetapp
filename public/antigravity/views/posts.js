import { escapeHtml } from '../../js/constants.js';
import { getCardToneMeta, getCategoryTone } from '../../js/categories.js';
import { CHAT_BUBBLE_ICON, SHARE_ICON, renderAvatar, sharePost } from '../../js/ui/activity-actions.js';
import { getLikeHeartStyle, renderHeartSvg } from '../../js/ui/activity-likes.js';
import { getPostDateTile } from '../../js/ui/feed.js';
import { openModerationModal } from '../../js/ui/moderation-modal.js';

export async function renderPosts(container, ctx) {
  const api = ctx.api;
  container.innerHTML = `<div class="ag-skeleton"></div><div class="ag-skeleton"></div>`;
  const [user, moments, activities] = await Promise.all([
    api.getSessionUser().catch(() => null),
    api.listPublicMoments().catch(() => []),
    api.listActivities().catch(() => []),
  ]);
  const published = moments.filter(m => m.is_published);
  const openThreads = new Set();

  const eligibleActivities = user
    ? activities.filter(a => (a.creator_id === user.id || (a.my_participation && !['left', 'walked_away'].includes(a.my_participation.status))) && !moments.some(m => m.activity_id === a.id && m.author_id === user.id))
    : [];

  const openCompose = (preselectId = null) => {
    if (!user) { ctx.requireAuth('posts'); return; }
    const bodyEl = ctx.openSheet('Share an experience', eligibleActivities.length ? `
      <form id="ag-p-form" class="stack-md">
        <div class="field">
          <label class="label" for="ag-p-act">From meetup</label>
          <select id="ag-p-act" class="select">
            ${eligibleActivities.map(a => `<option value="${escapeHtml(a.id)}"${a.id === preselectId ? ' selected' : ''}>${escapeHtml(a.title)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="label" for="ag-p-text">How did it go?</label>
          <textarea id="ag-p-text" class="textarea" maxlength="1000" required placeholder="Share a quick moment from the meetup…"></textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-full">Publish post</button>
      </form>
    ` : `<p class="hint">Join or host a meetup first, then share how it went here.</p><button type="button" class="btn btn-primary btn-sm" id="ag-p-browse">Browse activities</button>`);
    bodyEl.querySelector('#ag-p-browse')?.addEventListener('click', () => { ctx.closeSheet(); ctx.navigate('explore'); });
    bodyEl.querySelector('#ag-p-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const actId = bodyEl.querySelector('#ag-p-act').value;
      const text = bodyEl.querySelector('#ag-p-text').value.trim();
      if (!text) return;
      try {
        await api.createPublicMoment(actId, { reflection: text });
        ctx.showToast('Post published!');
        ctx.closeSheet();
        renderPosts(container, ctx);
      } catch (err) { ctx.showToast(err.message || 'Could not publish.', true); }
    });
  };

  container.innerHTML = `
    <div class="ag-page-head-row">
      <div class="ag-page-head">
        <h1 class="ag-h1">Posts</h1>
        <p class="ag-sub">Stories from real meetups.</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" id="ag-p-new">+ Share</button>
    </div>

    ${published.length ? `<div class="ag-card-list" id="ag-posts-list">${published.map(m => {
      const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta({ category: m.category, categories: m.categories });
      const cats = (Array.isArray(m.categories) && m.categories.length ? m.categories : [m.category || 'Other']).filter(Boolean);
      const tile = getPostDateTile(m.activity_date);
      const author = m.author_name || 'Member';
      const isOwner = user && m.author_id === user.id;
      const sub = [m.activity_title, m.city].filter(Boolean).join(' · ');
      const cCount = Math.max(0, Number(m.comment_count) || 0);
      const lCount = Math.max(0, Number(m.like_count) || 0);
      return `<article class="ag-card card-tone-${primaryTone}" data-post-card="${escapeHtml(m.id)}" data-stripe-count="${stripeTones.length}" style="${stripeStyle}">
        <div class="ag-card-body-btn" style="cursor:default;">
          <div class="ag-time-tile tone-${primaryTone}">
            <span class="ag-time-top">${escapeHtml(tile.top)}</span>
            <span class="ag-time-bottom">${escapeHtml(tile.bottom)}</span>
          </div>
          <div class="ag-card-main">
            <div class="ag-card-title-row">
              <p class="ag-post-quote">${escapeHtml(m.reflection || m.activity_title)}</p>
              ${isOwner ? `<details class="ag-menu">
                <summary aria-label="Post options">•••</summary>
                <div class="ag-menu-list">
                  <button type="button" class="btn btn-ghost btn-sm" data-edit-post="${escapeHtml(m.id)}" style="justify-content:flex-start;">Edit</button>
                  <button type="button" class="btn btn-ghost btn-sm" data-del-post="${escapeHtml(m.id)}" style="justify-content:flex-start;color:var(--danger);">Delete</button>
                </div>
              </details>` : ''}
            </div>
            ${sub ? `<div class="ag-post-sub">${escapeHtml(sub)}</div>` : ''}
            <div class="ag-card-meta-row">
              ${cats.map(c => `<span class="pill pill-xs tone-${getCategoryTone(c)}">${escapeHtml(c)}</span>`).join('')}
            </div>
          </div>
        </div>
        <div class="ag-card-footer">
          <span class="ag-avatar-tip" tabindex="0" data-tooltip="${escapeHtml(author)}" title="${escapeHtml(author)}" aria-label="Posted by ${escapeHtml(author)}">${renderAvatar(author, 'sm')}</span>
          <div class="ag-footer-actions">
            <button type="button" class="ag-foot-btn" data-toggle-pcomments="${escapeHtml(m.id)}">${CHAT_BUBBLE_ICON}<span>Comments</span><span data-pcount="${escapeHtml(m.id)}">${cCount || ''}</span></button>
            <button type="button" class="ag-foot-btn" data-share-post="${escapeHtml(m.id)}">${SHARE_ICON}<span class="ag-hide-xs">Share</span></button>
            ${!isOwner ? `<button type="button" class="ag-foot-btn is-report" data-report-post="${escapeHtml(m.id)}">Report / Block</button>` : ''}
            <button type="button" class="activity-like" data-like-post="${escapeHtml(m.id)}" aria-pressed="${Boolean(m.liked_by_me)}">${renderHeartSvg(`post:${m.id}`, Boolean(m.liked_by_me))}<span>${lCount}</span></button>
          </div>
        </div>
        <div class="ag-post-comments hidden" data-pcomments-panel="${escapeHtml(m.id)}"></div>
      </article>`;
    }).join('')}</div>` : `<div class="ag-empty"><h3>No posts yet</h3><p>Finish an activity and share your story here.</p></div>`}
  `;

  container.querySelector('#ag-p-new').onclick = () => openCompose();
  if (ctx.params?.composeActivityId) openCompose(ctx.params.composeActivityId);

  container.querySelectorAll('[data-share-post]').forEach(btn => {
    btn.onclick = () => {
      const m = published.find(x => x.id === btn.dataset.sharePost);
      if (m) sharePost(m, ctx);
    };
  });
  container.querySelectorAll('[data-report-post]').forEach(btn => {
    btn.onclick = () => {
      if (!user) { ctx.requireAuth('posts'); return; }
      const m = published.find(x => x.id === btn.dataset.reportPost);
      if (m) openModerationModal(ctx, { targetType: 'moment', targetId: m.id, targetLabel: 'post', authorId: m.author_id, authorName: m.author_name, onDone: () => renderPosts(container, ctx) });
    };
  });
  container.querySelectorAll('[data-like-post]').forEach(btn => {
    btn.onclick = async () => {
      if (!user) { ctx.requireAuth('posts'); return; }
      const m = published.find(x => x.id === btn.dataset.likePost);
      if (!m || btn.dataset.busy === '1') return;
      btn.dataset.busy = '1';
      try {
        const liked = !m.liked_by_me;
        const res = await api.setPostLiked(m.id, liked);
        m.liked_by_me = res.liked_by_me;
        m.like_count = res.like_count;
        if (liked && m.liked_by_me) getLikeHeartStyle(`post:${m.id}`, true);
        btn.setAttribute('aria-pressed', String(Boolean(m.liked_by_me)));
        btn.innerHTML = `${renderHeartSvg(`post:${m.id}`, Boolean(m.liked_by_me))}<span>${Math.max(0, Number(m.like_count) || 0)}</span>`;
      } catch (err) { ctx.showToast(err.message || 'Could not update like.', true); }
      finally { delete btn.dataset.busy; }
    };
  });
  container.querySelectorAll('[data-edit-post]').forEach(btn => {
    btn.onclick = () => {
      const m = published.find(x => x.id === btn.dataset.editPost);
      if (!m) return;
      const bodyEl = ctx.openSheet('Edit post', `<form id="ag-pe-form" class="stack-md">
        <textarea id="ag-pe-text" class="textarea" maxlength="1000" required>${escapeHtml(m.reflection || '')}</textarea>
        <button type="submit" class="btn btn-primary btn-full">Save changes</button>
      </form>`);
      bodyEl.querySelector('#ag-pe-form').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await api.updatePublicMoment(m.id, { reflection: bodyEl.querySelector('#ag-pe-text').value.trim() }, m.revision);
          ctx.showToast('Post updated.');
          ctx.closeSheet();
          renderPosts(container, ctx);
        } catch (err) { ctx.showToast(err.message || 'Could not update post.', true); }
      };
    };
  });
  container.querySelectorAll('[data-del-post]').forEach(btn => {
    btn.onclick = () => {
      const postId = btn.dataset.delPost;
      const bodyEl = ctx.openSheet('Delete post?', `
        <p class="hint">This deletes the post for everyone.</p>
        <div class="row-between">
          <button type="button" class="btn btn-outline btn-sm" id="ag-dp-cancel">Cancel</button>
          <button type="button" class="btn btn-danger btn-sm" id="ag-dp-confirm">Delete post</button>
        </div>
      `);
      bodyEl.querySelector('#ag-dp-cancel').onclick = () => ctx.closeSheet();
      bodyEl.querySelector('#ag-dp-confirm').onclick = async (e) => {
        e.currentTarget.disabled = true;
        try {
          await api.deletePublicMoment(postId);
          ctx.closeSheet();
          ctx.showToast('Post deleted.');
          renderPosts(container, ctx);
        } catch (err) { ctx.showToast(err.message || 'Could not delete post.', true); }
      };
    };
  });

  const loadPostComments = async (postId, panel) => {
    panel.innerHTML = '<p class="hint">Loading comments…</p>';
    try {
      const res = await api.listPostComments(postId, { limit: 50 });
      const rows = Array.isArray(res) ? res : (res?.comments || []);
      const countEl = container.querySelector(`[data-pcount="${postId}"]`);
      if (countEl) countEl.textContent = rows.length ? String(rows.length) : '';
      panel.innerHTML = `
        <div class="ag-comment-list">
          ${rows.length ? rows.map(c => {
            const cName = c.display_name || c.author?.display_name || c.author_name || 'Member';
            return `<div class="ag-comment">
            <div class="ag-comment-head"><span class="ag-comment-author">${renderAvatar(cName, 'xs')}<span>${escapeHtml(cName)}</span></span></div>
            <p class="ag-comment-body">${escapeHtml(c.body || '')}</p>
            <div class="ag-comment-foot">
              <button type="button" class="comment-like-btn${c.liked_by_me ? ' is-liked' : ''}" data-plike="${escapeHtml(c.id)}" aria-pressed="${Boolean(c.liked_by_me)}">${renderHeartSvg(`pcomment:${c.id}`, Boolean(c.liked_by_me), { className: 'comment-heart' })}<span>${c.like_count || ''}</span></button>
              ${user && c.author_id === user.id ? `<button type="button" class="ag-foot-btn is-report" data-pdel="${escapeHtml(c.id)}">Delete</button>` : user ? `<button type="button" class="ag-foot-btn is-report" data-preport="${escapeHtml(c.id)}">Report</button>` : ''}
            </div>
          </div>`;
          }).join('') : '<p class="hint">No comments yet.</p>'}
        </div>
        ${user ? `<form class="ag-comment-form" data-pform="${escapeHtml(postId)}">
          <textarea id="ag-pcomment-${escapeHtml(postId)}" name="comment" class="textarea" rows="1" maxlength="1000" placeholder="Add a comment…" required></textarea>
          <button type="submit" class="btn btn-primary btn-sm">Send</button>
        </form>` : '<p class="hint">Sign in to comment.</p>'}
      `;
      panel.querySelectorAll('[data-plike]').forEach(btn => {
        btn.onclick = async () => {
          if (!user) { ctx.requireAuth('posts'); return; }
          const c = rows.find(x => x.id === btn.dataset.plike);
          if (!c) return;
          const liked = !c.liked_by_me;
          const out = await api.setPostCommentLike(c.id, liked);
          c.liked_by_me = out.liked_by_me;
          c.like_count = out.like_count;
          if (liked && c.liked_by_me) getLikeHeartStyle(`pcomment:${c.id}`, true);
          btn.classList.toggle('is-liked', Boolean(c.liked_by_me));
          btn.innerHTML = `${renderHeartSvg(`pcomment:${c.id}`, Boolean(c.liked_by_me), { className: 'comment-heart' })}<span>${c.like_count || ''}</span>`;
        };
      });
      panel.querySelectorAll('[data-pdel]').forEach(btn => {
        btn.onclick = async () => {
          await api.deletePostComment(btn.dataset.pdel);
          loadPostComments(postId, panel);
        };
      });
      panel.querySelectorAll('[data-preport]').forEach(btn => {
        btn.onclick = () => {
          const c = rows.find(x => x.id === btn.dataset.preport);
          if (!c) return;
          const cName = c.display_name || c.author?.display_name || c.author_name || 'Member';
          openModerationModal(ctx, { targetType: 'post_comment', targetId: c.id, targetLabel: 'comment', authorId: c.author_id, authorName: cName, onDone: () => loadPostComments(postId, panel) });
        };
      });
      panel.querySelector('[data-pform]')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const ta = e.currentTarget.querySelector('textarea');
        const text = ta.value.trim();
        if (!text) return;
        await api.addPostComment(postId, text, `agp-${Date.now()}-${Math.random().toString(36).slice(2)}`);
        loadPostComments(postId, panel);
      });
    } catch {
      panel.innerHTML = '<p class="hint">Could not load comments.</p>';
    }
  };

  container.querySelectorAll('[data-toggle-pcomments]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.togglePcomments;
      const panel = container.querySelector(`[data-pcomments-panel="${id}"]`);
      if (openThreads.has(id)) {
        openThreads.delete(id);
        panel.classList.add('hidden');
      } else {
        openThreads.add(id);
        panel.classList.remove('hidden');
        loadPostComments(id, panel);
      }
    };
  });
}


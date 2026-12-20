import { escapeHtml, formatFriendlyDate } from '../constants.js';
import { store } from '../store.js';
import { openModerationModal } from './moderation-modal.js';

export async function renderFeed(container, ctx) {
  // Capture the read cutoff before loading the posts; a later publication stays unread.
  const notices = await store.listNotifications().catch(() => []);
  const [moments, user] = await Promise.all([
    store.listPublicMoments(),
    store.getSessionUser(),
  ]);

  const pending = moments.filter((m) => !m.is_published);
  const published = moments.filter(m => m.is_published).sort((a, b) =>
    (b.published_at || b.created_at || '').localeCompare(a.published_at || a.created_at || ''));

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Posts</h1>
      <p class="section-sub">
        Experiences from people who met through an activity.
      </p>
    </div>

    <button type="button" id="share-experience" class="btn btn-outline">Share an experience</button>

    ${
      pending.length > 0
        ? `
      <details class="disclosure card" id="pending-posts">
      <summary>Posts awaiting approval (${pending.length})</summary>
      <p class="hint">A post stays private until everyone in it agrees.</p>
      <div class="stack-md disclosure-body">
        ${pending.map((m) => renderPendingMoment(m, user?.id)).join('')}
      </div></details>`
        : ''
    }

    <div class="stack-md" id="published-posts">
      ${
        published.length === 0
          ? `<div class="card empty-state">No posts yet. Complete a meetup, then share your experience.</div>`
          : published.map((m) => renderPublishedMoment(m, user?.id)).join('')
      }
    </div>
  `;

  container.querySelector('#share-experience').onclick = async () => {
    await ctx.navigate('active');
    document.getElementById('meetup-history')?.scrollIntoView({ block: 'start' });
  };

  container.querySelectorAll('[data-approve-moment]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await store.approvePublicMoment(btn.getAttribute('data-approve-moment'));
        ctx.showToast('Consent recorded!');
        renderFeed(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Could not record consent.', true);
        btn.disabled = false;
      }
    });
  });

  container.querySelectorAll('[data-sim-consent]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await store.simulatePartnerApproval(btn.getAttribute('data-sim-consent'));
        ctx.showToast('Mutual consent complete! Your story is published.');
        renderFeed(container, ctx);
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
        authorName: moment.participant_names?.[0] || 'author',
        onDone: () => renderFeed(container, ctx),
      });
    });
  });

  if (user && !document.hidden) {
    const displayed = new Set(published.map(post => post.id));
    const cutoffs = new Map();
    for (const notice of notices) {
      if (notice.kind !== 'post_published' || notice.read_at || !displayed.has(notice.post_id)) continue;
      if ((notice.created_at || '') > (cutoffs.get(notice.post_id) || '')) cutoffs.set(notice.post_id, notice.created_at);
    }
    if (cutoffs.size) {
      await Promise.allSettled([...cutoffs].map(([postId, through]) => store.markPostNotificationsRead(postId, through)));
      ctx.refreshNotifications?.();
    }
  }
}

function renderPendingMoment(m, userId) {
  const iApproved = userId ? (m.approved_by || []).includes(userId) : false;
  const approvedCount = (m.approved_by || []).length;
  const neededCount = Math.max(2, (m.participant_ids || []).length);

  return `
    <article class="card-peach stack-sm">
      <div class="row-between">
        <span class="pill pill-peach">${escapeHtml(m.category)}</span>
        <span class="hint">${approvedCount} / ${neededCount} consented</span>
      </div>
      <h3 class="activity-title">${escapeHtml(m.activity_title)}</h3>
      ${m.reflection ? `<p class="moment-quote">“${escapeHtml(m.reflection)}”</p>` : ''}
      <div class="row-wrap">
        ${
          !iApproved
            ? `<button type="button" class="btn btn-primary btn-sm" data-approve-moment="${escapeHtml(m.id)}">Approve post</button>`
            : `<span class="hint" style="color:var(--accent-ink);">You consented. Waiting for your meetup partner.</span>`
        }
        ${
          store.isDemoMode()
            ? `<button type="button" class="btn btn-peach btn-sm" data-sim-consent="${escapeHtml(m.id)}">Simulate Partner Consent (Demo)</button>`
            : ''
        }
      </div>
    </article>
  `;
}

function renderPublishedMoment(m, currentUserId) {
  const names = (m.participant_names || []).filter(Boolean);
  const isOwner = currentUserId && m.author_id === currentUserId;
  return `
    <article class="card stack-sm" data-post-id="${escapeHtml(m.id)}">
      <div class="row-between">
        <span class="pill">${escapeHtml(m.category)}</span>
        <span class="hint">${escapeHtml(m.city || 'Any city')} · ${escapeHtml(formatFriendlyDate(m.activity_date))}</span>
      </div>

      <h3 class="activity-title">${escapeHtml(m.activity_title)}</h3>

      ${m.reflection ? `<p class="moment-quote">“${escapeHtml(m.reflection)}”</p>` : ''}


      <div class="host-line">
        <span>${names.length ? `With <strong class="host-name">${escapeHtml(names.join(' & '))}</strong>` : 'Mutual-consent reflection'}</span>
        <div class="row-wrap">
          ${
            !isOwner
              ? `<button type="button" class="btn-link" data-mod-moment="${escapeHtml(m.id)}">Report / Block</button>`
              : ''
          }
          <span class="pill pill-neutral">${m.location_confirmed ? "Met · location checked" : "Mutually confirmed"}</span>
        </div>
      </div>
    </article>
  `;
}


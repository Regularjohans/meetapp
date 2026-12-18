import { escapeHtml, formatFriendlyDate, safeImageUrl } from '../constants.js';
import { store } from '../store.js';
import { openModerationModal } from './moderation-modal.js';

export async function renderFeed(container, ctx) {
  const [moments, user] = await Promise.all([
    store.listPublicMoments(),
    store.getSessionUser(),
  ]);

  const pending = moments.filter((m) => !m.is_published);
  const published = moments.filter((m) => m.is_published);

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Humans Out There</h1>
      <p class="section-sub">
        Real moments shared after an activity completes — published only when mutual consent is recorded. Completely separate from the private Safety Vault.
      </p>
    </div>

    ${
      pending.length > 0
        ? `
      <h2 class="sub-heading">Awaiting Mutual Consent</h2>
      <div class="stack-md">
        ${pending.map((m) => renderPendingMoment(m, user?.id)).join('')}
      </div>`
        : ''
    }

    <h2 class="sub-heading">Published Reflections</h2>
    <div class="stack-md">
      ${
        published.length === 0
          ? `<div class="card empty-state">No public reflections yet. Complete an activity and share with mutual consent.</div>`
          : published.map((m) => renderPublishedMoment(m, user?.id)).join('')
      }
    </div>
  `;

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
        ctx.showToast('Mutual consent complete! Published to Humans Out There.');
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
      ${safeImageUrl(m.photo_url) ? `<img class="moment-photo" src="${escapeHtml(safeImageUrl(m.photo_url))}" alt="Optional shared moment snapshot" />` : ''}
      <div class="row-wrap">
        ${
          !iApproved
            ? `<button type="button" class="btn btn-primary btn-sm" data-approve-moment="${escapeHtml(m.id)}">Approve & Publish</button>`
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
    <article class="card stack-sm">
      <div class="row-between">
        <span class="pill">${escapeHtml(m.category)}</span>
        <span class="hint">${escapeHtml(m.city || 'Any city')} · ${escapeHtml(formatFriendlyDate(m.activity_date))}</span>
      </div>

      <h3 class="activity-title">${escapeHtml(m.activity_title)}</h3>

      ${m.reflection ? `<p class="moment-quote">“${escapeHtml(m.reflection)}”</p>` : ''}

      ${safeImageUrl(m.photo_url) ? `<img class="moment-photo" src="${escapeHtml(safeImageUrl(m.photo_url))}" alt="Shared activity moment" />` : ''}

      <div class="host-line">
        <span>${names.length ? `Humans: <strong class="host-name">${escapeHtml(names.join(' & '))}</strong>` : 'Mutual-consent reflection'}</span>
        <div class="row-wrap">
          ${
            !isOwner
              ? `<button type="button" class="btn-link" data-mod-moment="${escapeHtml(m.id)}">Report / Block</button>`
              : ''
          }
          <span class="pill pill-neutral">Published</span>
        </div>
      </div>
    </article>
  `;
}


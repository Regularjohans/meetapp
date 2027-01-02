import { escapeHtml, formatFriendlyDate } from '../../js/constants.js';
import { getCardToneMeta, getCategoryTone } from '../../js/categories.js';
import { activityStart, formatActivitySchedule, formatStartsSoon, getActivityTimeTile, getMeetupStatusMeta, partitionMeetups } from '../../js/activity-order.js';
import { isCancelledActivity, renderCancellationNotice } from '../../js/activity-cancellation.js';
import { getActivityIntentLabels } from '../../js/activity-intent.js';
import { getDemoGPS, requestLiveGPS } from '../../js/safety.js';
import { SHARE_ICON, buildHostAgainParams, buildMapsUrl, downloadActivityIcs, renderAvatar, shareActivity } from '../../js/ui/activity-actions.js';
import { openActivitySheet } from './explore.js';

let activeTab = 'upcoming';

export async function renderMeetups(container, ctx) {
  const api = ctx.api;
  const user = await api.getSessionUser().catch(() => null);
  if (!user) {
    container.innerHTML = `<div class="ag-empty">
      <h3>Your Meetups live here</h3>
      <p>Sign in with Google or Apple — or try the interactive Oslo preview.</p>
      <div class="row-wrap">
        <button type="button" class="btn btn-primary btn-sm" id="ag-m-signin">Sign in</button>
        <button type="button" class="btn btn-outline btn-sm" id="ag-m-preview">Try preview</button>
      </div>
    </div>`;
    container.querySelector('#ag-m-signin').onclick = () => ctx.navigate('profile');
    container.querySelector('#ag-m-preview').onclick = () => ctx.enterPreviewMode();
    return;
  }

  container.innerHTML = `<div class="ag-skeleton"></div><div class="ag-skeleton"></div>`;
  const [activities, moments] = await Promise.all([
    api.listActivities().catch(() => []),
    api.listPublicMoments().catch(() => []),
  ]);
  const { upcoming, history } = partitionMeetups(activities);
  const myPost = (a) => moments.find(m => m.activity_id === a.id && m.author_id === user.id);

  const paint = () => {
    const first = upcoming[0] || null;
    const restUpcoming = upcoming.slice(1);
    const showList = activeTab === 'upcoming' ? restUpcoming : history;

    const featuredHtml = first ? (() => {
      const { primaryTone } = getCardToneMeta(first);
      const tile = getActivityTimeTile(first);
      const soon = formatStartsSoon(first);
      const mapsUrl = buildMapsUrl(first);
      const isHost = first.creator_id === user.id;
      const participants = (first.participants || []).filter(p => !['left', 'walked_away'].includes(p.status));
      const confirmed = Boolean(first.my_participation?.met_confirmed_at);
      const checkedIn = Boolean(first.my_participation?.checked_in_at);
      return `<article class="ag-featured-card">
        <div class="row-between">
          <span class="ag-featured-eyebrow">Up next${soon ? ` · ${escapeHtml(soon)}` : ''}</span>
          <span class="ag-status-pill">${isHost ? 'Hosting' : confirmed ? '✓ Confirmed' : 'Going'}</span>
        </div>
        <div style="display:flex;gap:12px;align-items:flex-start;">
          <div class="ag-time-tile tone-${primaryTone}">
            <span class="ag-time-top">${escapeHtml(tile.top)}</span>
            <span class="ag-time-bottom">${escapeHtml(tile.bottom)}</span>
          </div>
          <div class="stack-xs" style="min-width:0;flex:1;">
            <h2 class="ag-card-title" style="font-size:1.1rem;">${escapeHtml(first.title)}</h2>
            <div class="hint">${escapeHtml(formatActivitySchedule(first, formatFriendlyDate))}</div>
            ${first.meeting_spot || first.city ? `<div class="hint">${escapeHtml([first.meeting_spot, first.city].filter(Boolean).join(' · '))}${mapsUrl ? ` · <a href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener" style="color:var(--primary);font-weight:700;">Maps</a>` : ''}</div>` : ''}
          </div>
        </div>
        ${participants.length ? `<div class="ag-avatar-stack">${participants.map(p => `<span class="ag-attendee-chip">${renderAvatar(p.display_name || 'Member', 'xs')}<span>${escapeHtml(p.display_name || 'Member')}</span></span>`).join('')}</div>` : ''}
        <div class="row-wrap">
          <button type="button" class="btn btn-primary btn-sm" data-open-id="${escapeHtml(first.id)}" data-focus="1">Open comments</button>
          <button type="button" class="btn btn-outline btn-sm" data-checkin="${escapeHtml(first.id)}">${confirmed ? 'Confirmed' : checkedIn ? 'Check in again' : "We’ve met"}</button>
          <button type="button" class="btn btn-outline btn-sm" data-share-id="${escapeHtml(first.id)}">${SHARE_ICON} Share</button>
          <button type="button" class="btn btn-outline btn-sm" data-ics-id="${escapeHtml(first.id)}">Calendar</button>
        </div>
      </article>`;
    })() : '';

    const rowHtml = (a, isPast) => {
      const { primaryTone, stripeTones, stripeStyle } = getCardToneMeta(a);
      const tile = getActivityTimeTile(a);
      const isHost = a.creator_id === user.id;
      const cancelled = isCancelledActivity(a);
      const meta = getMeetupStatusMeta({
        past: isPast,
        confirmed: Boolean(a.my_participation?.met_confirmed_at),
        checkedIn: Boolean(a.my_participation?.checked_in_at),
        hasOthers: Number(a.participant_count) > 1,
      });
      const existingPost = myPost(a);
      const canPost = isPast && !cancelled && !existingPost && a.status !== 'ended_early';
      const labels = getActivityIntentLabels(a);
      return `<article class="ag-card card-tone-${primaryTone}" data-stripe-count="${stripeTones.length}" style="${stripeStyle}">
        <button type="button" class="ag-card-body-btn" data-open-id="${escapeHtml(a.id)}">
          <div class="ag-time-tile tone-${primaryTone}">
            <span class="ag-time-top">${escapeHtml(tile.top)}</span>
            <span class="ag-time-bottom">${escapeHtml(tile.bottom)}</span>
          </div>
          <div class="ag-card-main">
            <div class="ag-card-title-row">
              <h3 class="ag-card-title">${escapeHtml(a.title)}</h3>
              <span class="ag-status-pill">${cancelled ? 'Cancelled' : isHost ? (labels.isHelp ? 'Yours' : 'Hosting') : escapeHtml(meta.label || (isPast ? 'Past' : 'Going'))}</span>
            </div>
            <div class="ag-card-spot">${escapeHtml(formatActivitySchedule(a, formatFriendlyDate))}</div>
            ${cancelled ? renderCancellationNotice(a) : ''}
          </div>
        </button>
        ${canPost || existingPost || isHost ? `<div class="ag-card-footer">
          <span>${isPast && isHost ? `<button type="button" class="btn-link" style="font-size:0.74rem;padding:0;" data-host-again="${escapeHtml(a.id)}">Host again →</button>` : ''}</span>
          <div class="ag-footer-actions">
            ${canPost ? `<button type="button" class="btn btn-soft btn-xs" data-write-post="${escapeHtml(a.id)}">Share how it went</button>` : ''}
            ${existingPost ? `<button type="button" class="btn btn-outline btn-xs" data-view-posts="1">View post</button>` : ''}
            <button type="button" class="ag-foot-btn" data-open-id="${escapeHtml(a.id)}" data-focus="1">Comments</button>
          </div>
        </div>` : ''}
      </article>`;
    };

    container.innerHTML = `
      <div class="ag-page-head">
        <h1 class="ag-h1">Meetups</h1>
        <p class="ag-sub">Your upcoming plans and past stories.</p>
      </div>

      ${featuredHtml}

      <div class="ag-segmented">
        <button type="button" data-seg="upcoming" class="${activeTab === 'upcoming' ? 'is-active' : ''}">Upcoming (${upcoming.length})</button>
        <button type="button" data-seg="past" class="${activeTab === 'past' ? 'is-active' : ''}">Past (${history.length})</button>
      </div>

      ${activeTab === 'upcoming' && !upcoming.length
        ? `<div class="ag-empty"><h3>No upcoming plans yet</h3><p>Join something spontaneous or start your own.</p><button type="button" class="btn btn-primary btn-sm" id="ag-m-browse">Find an activity</button></div>`
        : showList.length
          ? `<div class="ag-card-list">${showList.map(a => rowHtml(a, activeTab === 'past')).join('')}</div>`
          : activeTab === 'upcoming'
            ? '<p class="hint" style="text-align:center;">That’s your only upcoming meetup — nice and focused.</p>'
            : '<div class="ag-empty"><h3>No past meetups yet</h3><p>Meetups you finish appear here so you can share how it went.</p></div>'
      }
    `;

    container.querySelector('#ag-m-browse')?.addEventListener('click', () => ctx.navigate('explore'));
    container.querySelectorAll('[data-seg]').forEach(btn => {
      btn.onclick = () => { activeTab = btn.dataset.seg; paint(); };
    });
    container.querySelectorAll('[data-open-id]').forEach(btn => {
      btn.onclick = () => openActivitySheet(btn.dataset.openId, ctx, { focusComments: btn.dataset.focus === '1', onUpdated: () => renderMeetups(container, ctx) });
    });
    container.querySelectorAll('[data-share-id]').forEach(btn => {
      btn.onclick = () => {
        const a = activities.find(x => x.id === btn.dataset.shareId);
        if (a) shareActivity(a, ctx);
      };
    });
    container.querySelectorAll('[data-ics-id]').forEach(btn => {
      btn.onclick = () => {
        const a = activities.find(x => x.id === btn.dataset.icsId);
        if (a) downloadActivityIcs(a, ctx);
      };
    });
    container.querySelectorAll('[data-checkin]').forEach(btn => {
      btn.onclick = async () => {
        const a = activities.find(x => x.id === btn.dataset.checkin);
        if (!a) return;
        btn.disabled = true;
        btn.textContent = 'Checking…';
        try {
          const gps = ctx.isPreviewMode ? getDemoGPS(a.city) : await requestLiveGPS();
          const res = await api.submitCheckIn(a.id, gps);
          ctx.showToast(res?.confirmed ? 'Meetup confirmed together!' : 'Checked in! Waiting for the other person.');
          await renderMeetups(container, ctx);
        } catch (err) {
          ctx.showToast(err.message || 'Could not check in.', true);
          btn.disabled = false;
          btn.textContent = "We’ve met";
        }
      };
    });
    container.querySelectorAll('[data-view-posts]').forEach(btn => {
      btn.onclick = () => ctx.navigate('posts');
    });
    container.querySelectorAll('[data-write-post]').forEach(btn => {
      btn.onclick = () => {
        const a = activities.find(x => x.id === btn.dataset.writePost);
        if (a) ctx.navigate('posts', { composeActivityId: a.id });
      };
    });
    container.querySelectorAll('[data-host-again]').forEach(btn => {
      btn.onclick = () => {
        const a = activities.find(x => x.id === btn.dataset.hostAgain);
        if (a) ctx.navigate('create', buildHostAgainParams(a));
      };
    });
  };

  paint();
}


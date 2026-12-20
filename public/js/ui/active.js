import { SAFETY_FLAG_REASONS, escapeHtml, formatFriendlyDate } from '../constants.js';
import { requestLiveGPS, getDemoGPS } from '../safety.js';
import { store } from '../store.js';
import { openModerationModal } from './moderation-modal.js';

let refreshTimer = null;
let rendering = false;
let busy = false;
const dismissed = new Set();
const errors = new Map();

export function cleanupActiveResources() {
  clearInterval(refreshTimer);
  refreshTimer = null;
}

export async function renderActive(container, ctx) {
  cleanupActiveResources();
  const user = await store.getSessionUser();
  if (!store.isDemoMode() && !user) {
    container.innerHTML = `<h1 class="section-heading">Meetups</h1>
      <div class="card stack-md"><p>Sign in to manage your meetups.</p>
      <button class="btn btn-primary" id="active-signin">Sign In</button></div>`;
    container.querySelector('#active-signin').onclick = () => ctx.requireAuth('active');
    return;
  }
  const [activities, moments] = await Promise.all([store.listActivities(), store.listPublicMoments()]);
  const joined = activities.filter(a => a.my_participation && !['left', 'walked_away'].includes(a.my_participation.status));
  const current = joined.filter(a => ['open', 'active'].includes(a.status)).sort((a, b) => {
    if (a.id === ctx.params?.activityId) return -1;
    if (b.id === ctx.params?.activityId) return 1;
    return `${a.activity_date} ${a.start_time}`.localeCompare(`${b.activity_date} ${b.start_time}`);
  });
  const pendingShare = joined.filter(a => a.status === 'completed' && a.my_participation.met_confirmed_at &&
    !moments.some(m => m.activity_id === a.id) && !dismissed.has(a.id));
  const awaitingApproval = moments.filter(m => !m.is_published && !(m.approved_by || []).includes(user.id)).length;
  container.innerHTML = `<div><h1 class="section-heading">Your meetups</h1>
    <p class="section-sub">Your plans, from joining to meeting.</p></div>
    ${current.length ? current.map(a => meetupCard(a, user.id)).join('') : `<div class="card empty-state stack-md"><p class="compact-copy">No upcoming plans yet.</p><button class="btn btn-primary" id="meetups-explore">Find an activity</button></div>`}
    ${pendingShare.map(shareCard).join('')}
    <button type="button" id="meetups-stories" class="btn btn-outline">Meetup stories${awaitingApproval ? ` · ${awaitingApproval} to approve` : ''}</button>`;
  container.querySelector('#meetups-stories').onclick = () => ctx.navigate('feed');
  const exploreBtn = container.querySelector('#meetups-explore');
  if (exploreBtn) exploreBtn.onclick = () => ctx.navigate('explore');

  const perform = (selector, fn) => container.querySelectorAll(selector).forEach(button => {
    button.onclick = async () => {
      busy = true; button.disabled = true;
      try { await fn(button); await renderActive(container, ctx); }
      catch (err) { ctx.showToast(err.message || 'Please try again.', true); button.disabled = false; }
      finally { busy = false; }
    };
  });
  perform('[data-confirm]', async button => {
    const id = button.dataset.confirm;
    const activity = current.find(a => a.id === id);
    button.textContent = activity.is_phone_call ? 'Confirming…' : 'Checking location…';
    try {
      const gps = activity.is_phone_call ? {} : await requestLiveGPS();
      const result = await store.submitCheckIn(id, gps);
      errors.delete(id);
      ctx.showToast(result?.confirmed ? 'Meetup confirmed together.' : 'Your confirmation is saved. Waiting for the other person.');
    } catch (err) {
      errors.set(id, err.recovery || err.message || 'Could not get your current location. Check permissions and try again.');
      ctx.showToast(err.title || err.message || 'Check-in needs your current location.', true);
    }
  });
  if (store.isDemoMode()) {
    perform('[data-demo-confirm]', async button => {
      const a = current.find(a => a.id === button.dataset.demoConfirm);
      await store.submitCheckIn(a.id, getDemoGPS(a.city));
      errors.delete(a.id);
    });
    perform('[data-demo-partner]', button => store.simulatePartnerCheckIn(button.dataset.demoPartner));
  }
  perform('[data-complete]', async button => {
    await store.completeActivity(button.dataset.complete);
    ctx.showToast('Meetup completed. Share a story if you both want to.');
  });
  perform('[data-leave]', async button => {
    await store.leaveActivity(button.dataset.leave);
    ctx.showToast('You left the meetup.');
  });
  perform('[data-refresh]', async () => {});
  container.querySelectorAll('[data-end]').forEach(button => {
    button.onclick = () => {
      ctx.showModal(`<h3 class="modal-title">End meetup?</h3><p>You can leave at any time. This ends the session for everyone.</p>
        <div class="row-between"><button class="btn btn-outline" id="end-cancel">Cancel</button>
        <button class="btn btn-primary" id="end-confirm">End Meetup</button></div>`);
      document.getElementById('end-cancel').onclick = ctx.closeModal;
      document.getElementById('end-confirm').onclick = async () => {
        busy = true;
        const confirm = document.getElementById('end-confirm'); confirm.disabled = true;
        try { await store.walkAwayActivity(button.dataset.end); ctx.closeModal(); await renderActive(container, ctx); }
        catch (err) { ctx.showToast(err.message, true); confirm.disabled = false; }
        finally { busy = false; }
      };
    };
  });
  container.querySelectorAll('[data-report]').forEach(button => {
    button.onclick = () => {
      const activity = current.find(a => a.id === button.dataset.report);
      ctx.showModal(`<h3 class="modal-title">Report a Safety Issue</h3>
        <p class="hint">Describe what happened. This is not an emergency service.</p>
        <form id="safety-report" class="stack-md">
        <label>Reason<select name="reason" class="select">${SAFETY_FLAG_REASONS.map(r => `<option>${escapeHtml(r)}</option>`).join('')}</select></label>
        <label>Details<textarea name="details" class="textarea" maxlength="500"></textarea></label>
        <label><input type="checkbox" name="end_session" checked /> End this meetup</label>
        <div class="row-between"><button type="button" class="btn btn-outline" id="report-cancel">Cancel</button>
        <button class="btn btn-danger" type="submit">Submit Report</button></div></form>`);
      document.getElementById('report-cancel').onclick = ctx.closeModal;
      document.getElementById('safety-report').onsubmit = async e => {
        e.preventDefault(); busy = true;
        const form = e.target, submit = form.querySelector('button[type="submit"]'); submit.disabled = true;
        try {
          await store.flagSafetyIssue(activity.id, { reason: form.reason.value, details: form.details.value, endSession: form.end_session.checked });
          ctx.closeModal(); ctx.showToast('Report sent for review.'); await renderActive(container, ctx);
        } catch (err) { ctx.showToast(err.message, true); submit.disabled = false; }
        finally { busy = false; }
      };
    };
  });
  container.querySelectorAll('[data-block]').forEach(button => {
    button.onclick = () => {
      const a = current.find(a => a.id === button.dataset.activity);
      const person = a.participants.find(p => p.user_id === button.dataset.block);
      openModerationModal(ctx, { targetType: 'user', targetId: person.user_id,
        targetLabel: 'participant', authorId: person.user_id, authorName: person.display_name,
        onBlock: () => store.walkAwayActivity(a.id),
        onDone: () => renderActive(container, ctx) });
    };
  });
  container.querySelectorAll('[data-skip]').forEach(button => {
    button.onclick = () => { dismissed.add(button.dataset.skip); renderActive(container, ctx); };
  });
  container.querySelectorAll('[data-share-form]').forEach(form => {
    form.onsubmit = async e => {
      e.preventDefault(); busy = true;
      const button = form.querySelector('button[type="submit"]'); button.disabled = true;
      try {
        await store.createPublicMoment(form.dataset.shareForm, { reflection: form.reflection.value });
        ctx.showToast('Story saved. Everyone in it must approve before it is public.'); ctx.navigate('feed');
      } catch (err) { ctx.showToast(err.message, true); button.disabled = false; }
      finally { busy = false; }
    };
  });
  if (current.length) refreshTimer = setInterval(async () => {
    if (rendering || busy || document.getElementById('modal-backdrop') ||
      container.querySelector('details[open]') ||
      Array.from(container.querySelectorAll('[data-share-form] textarea')).some(input => input.value.trim()) ||
      document.hidden || !container.querySelector('[data-refresh]')) return;
    rendering = true;
    try { await renderActive(container, ctx); } catch { /* Manual refresh remains available. */ }
    finally { rendering = false; }
  }, 10000);
}

function meetupCard(a, uid) {
  const mine = a.my_participation;
  const confirmed = Boolean(mine.met_confirmed_at);
  const others = (a.participants || []).filter(p => p.user_id !== uid && !['left', 'walked_away'].includes(p.status));
  const status = confirmed ? 'Together' : mine.checked_in_at ? 'Waiting for confirmation' : others.length ? 'Ready to meet' : 'Waiting for someone to join';
  const place = a.is_phone_call ? 'Phone call · Join from anywhere' : [a.meeting_spot, a.city].filter(Boolean).join(' · ');
  const next = confirmed ? 'Enjoy your time together. Tap complete when you’re done.' : !others.length ? 'Your activity is on Explore. Check back here for anyone who joins.' : mine.checked_in_at ? 'Your check-in is saved. The other person needs to confirm within 10 minutes.' : a.is_phone_call ? 'When your call starts, both tap below to confirm.' : 'When you’re together, both tap “We’ve met” to confirm.';
  return `<section class="card stack-md" data-meetup="${escapeHtml(a.id)}">
    <span class="pill">${status}</span>
    <div class="stack-sm">
      <h2 class="activity-title">${escapeHtml(a.title)}</h2>
      <p class="meetup-place"><strong>${escapeHtml(formatFriendlyDate(a.activity_date))} · ${escapeHtml(String(a.start_time || '').slice(0,5))}–${escapeHtml(String(a.end_time || '').slice(0,5))}</strong></p>
      <p class="meetup-place">${escapeHtml(place)}</p>
      ${others.length ? `<p class="meetup-people">With ${others.map(p => escapeHtml(p.display_name || 'a participant')).join(', ')}</p>` : ''}
    </div>
    <p class="meetup-next">${next}</p>
    ${!confirmed && others.length ? `
      ${!a.is_phone_call ? '<p class="hint compact-copy">Confirming uses your current location once to check that you’re nearby. It stays private.</p>' : ''}
      <button class="btn ${mine.checked_in_at ? 'btn-outline' : 'btn-primary'} btn-full" data-confirm="${escapeHtml(a.id)}">${mine.checked_in_at ? 'Check in again' : a.is_phone_call ? "We're on the call" : "We've met"}</button>
      ${errors.has(a.id) ? `<p class="card-danger">${escapeHtml(errors.get(a.id))}</p>` : ''}
      ${store.isDemoMode() && !a.is_phone_call ? `<button class="btn btn-outline btn-sm" data-demo-confirm="${escapeHtml(a.id)}">Simulate My Location (Demo)</button>` : ''}` : ''}
    ${store.isDemoMode() && !confirmed && others.length ? `<button class="btn btn-outline btn-sm" data-demo-partner="${escapeHtml(a.id)}">Simulate Partner Confirmation (Demo)</button>` : ''}
    ${a.status === 'active' && confirmed ? `<button class="btn btn-primary btn-full" data-complete="${escapeHtml(a.id)}">Complete meetup</button>` : ''}
    <details class="disclosure">
      <summary>Meetup details &amp; safety</summary>
      <div class="stack-sm disclosure-body">
        ${others.map(p => `<div class="row-between"><span class="hint">${escapeHtml(p.display_name)} · ${p.met_confirmed_at ? 'Confirmed' : p.checked_in_at ? 'Checked in' : 'Not checked in'}</span><button class="btn-link" data-block="${escapeHtml(p.user_id)}" data-activity="${escapeHtml(a.id)}">Report / Block</button></div>`).join('')}
        <p class="hint compact-copy">${a.is_phone_call ? 'Phone calls do not use location.' : 'Both people confirm within 10 minutes and 200 metres of each other. Exact coordinates are deleted within 15 minutes. No continuous tracking.'} Check-in does not verify identity or personal safety.</p>
        <button class="btn btn-outline btn-sm" data-refresh="${escapeHtml(a.id)}">Refresh meetup</button>
      </div>
    </details>
    <div class="row-between">
      ${a.status === 'open' ? `<button class="btn-link" data-leave="${escapeHtml(a.id)}">Leave activity</button>` : `<button class="btn-link" data-end="${escapeHtml(a.id)}">End meetup early</button>`}
      <button class="btn-link" data-report="${escapeHtml(a.id)}">Report a problem</button>
    </div>
  </section>`;
}

function shareCard(a) {
  return `<details class="disclosure card"><summary>Meetup completed · Share a story?</summary>
    <div class="stack-md disclosure-body">
      <h2 class="activity-title">${escapeHtml(a.title)}</h2>
      <p class="hint compact-copy">Optional. Everyone included must approve before your story is public. Exact locations are never shared.</p>
      <form data-share-form="${escapeHtml(a.id)}" class="stack-sm">
        <label for="story-${escapeHtml(a.id)}">What did you do together?</label>
        <textarea class="textarea" id="story-${escapeHtml(a.id)}" name="reflection" maxlength="1000" required placeholder="A good walk and a good conversation."></textarea>
        <button type="submit" class="btn btn-primary">Send for approval</button>
        <button type="button" class="btn btn-outline" data-skip="${escapeHtml(a.id)}">Skip</button>
      </form>
    </div></details>`;
}

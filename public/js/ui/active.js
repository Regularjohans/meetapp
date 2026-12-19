import { SAFETY_FLAG_REASONS, escapeHtml, formatDuration, formatFriendlyDate } from '../constants.js';
import { requestLiveGPS, getDemoGPS } from '../safety.js';
import { store } from '../store.js';
import { openModerationModal } from './moderation-modal.js';

let refreshTimer = null;
let timer = null;
let rendering = false;
let busy = false;
const dismissed = new Set();
const errors = new Map();

export function cleanupActiveResources() {
  clearInterval(refreshTimer);
  clearInterval(timer);
  refreshTimer = timer = null;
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
  const current = joined.filter(a => ['open', 'active'].includes(a.status));
  const pendingShare = joined.filter(a => a.status === 'completed' && a.my_participation.met_confirmed_at &&
    !moments.some(m => m.activity_id === a.id) && !dismissed.has(a.id));
  container.innerHTML = `<h1 class="section-heading">Meetups</h1>
    <p class="section-sub">Confirm when you meet. Leave whenever you want.</p>
    ${current.length ? current.map(a => meetupCard(a, user.id)).join('') : '<div class="card empty-state">No upcoming meetups. Explore an activity to join.</div>'}
    ${pendingShare.map(shareCard).join('')}`;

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
  timer = setInterval(() => container.querySelectorAll('[data-session-timer]').forEach(el => {
    el.textContent = formatDuration(Math.max(0, Math.floor((Date.now() - Number(el.dataset.sessionTimer)) / 1000)));
  }), 1000);
  if (current.length) refreshTimer = setInterval(async () => {
    if (rendering || busy || document.getElementById('modal-backdrop') ||
      container.querySelector('form') || document.hidden || !container.querySelector('[data-refresh]')) return;
    rendering = true;
    try { await renderActive(container, ctx); } catch { /* Manual refresh remains available. */ }
    finally { rendering = false; }
  }, 10000);
}

function meetupCard(a, uid) {
  const mine = a.my_participation;
  const confirmed = Boolean(mine.met_confirmed_at);
  const others = (a.participants || []).filter(p => p.user_id !== uid && !['left', 'walked_away'].includes(p.status));
  return `<section class="card stack-md">
    <div class="row-between"><span class="pill">${a.status === 'active' ? 'Meetup active' : 'Upcoming meetup'}</span>
    <button class="btn btn-outline btn-sm" data-refresh="${escapeHtml(a.id)}">Refresh</button></div>
    <h2 class="activity-title">${escapeHtml(a.title)}</h2>
    <p class="hint">${escapeHtml(formatFriendlyDate(a.activity_date))} · ${a.is_phone_call ? 'Phone call · Any city' : escapeHtml(a.city)}</p>
    <div class="stack-sm">${others.map(p => `<div class="row-between"><span>${escapeHtml(p.display_name)} · ${p.met_confirmed_at ? 'Confirmed' : p.checked_in_at ? 'Tapped confirmation' : 'Waiting'}</span>
      <button class="btn-link" data-block="${escapeHtml(p.user_id)}" data-activity="${escapeHtml(a.id)}">Report / Block</button></div>`).join('') || '<p class="hint">Waiting for someone to join.</p>'}</div>
    ${confirmed ? `<p class="hint">${a.is_phone_call ? 'Call confirmed together.' : 'You both confirmed, with nearby check-in locations.'}</p>` : `
      <p class="hint">${a.is_phone_call ? 'Both people confirm when the call starts. No location is needed.' :
      'Tap when you are together. We send your current location once to check that you are within 200 metres of another participant. Exact coordinates stay private and are deleted within 15 minutes. No continuous tracking.'}</p>
      <p class="hint">${mine.checked_in_at ? (a.is_phone_call ? 'Waiting for the other person to confirm. Both should tap within 10 minutes.' : 'Waiting for a nearby participant to confirm. Both should tap within 10 minutes; try again if the check expires.') : ''}</p>
      <button class="btn btn-primary btn-full" data-confirm="${escapeHtml(a.id)}">${a.is_phone_call ? "We're on the call" : "We've met"}</button>
      ${errors.has(a.id) ? `<p class="card-danger">${escapeHtml(errors.get(a.id))}</p>` : ''}
      ${store.isDemoMode() && !a.is_phone_call ? `<button class="btn btn-outline btn-sm" data-demo-confirm="${escapeHtml(a.id)}">Simulate My Location (Demo)</button>` : ''}`}
    ${store.isDemoMode() && !confirmed ? `<button class="btn btn-outline btn-sm" data-demo-partner="${escapeHtml(a.id)}">Simulate Partner Confirmation (Demo)</button>` : ''}
    ${a.status === 'active' ? `<div class="hint">Elapsed: <span data-session-timer="${new Date(a.started_at).getTime()}">${formatDuration(Math.max(0, Math.floor((Date.now()-new Date(a.started_at).getTime())/1000)))}</span></div>
      ${confirmed ? `<button class="btn btn-primary" data-complete="${escapeHtml(a.id)}">Complete Meetup</button>` : ''}` : ''}
    <div class="row-wrap"><button class="btn btn-danger-outline btn-sm" data-report="${escapeHtml(a.id)}">Report Safety Issue</button>
      <button class="btn btn-outline btn-sm" data-end="${escapeHtml(a.id)}">End Meetup</button>
      ${a.status === 'open' ? `<button class="btn btn-outline btn-sm" data-leave="${escapeHtml(a.id)}">Leave</button>` : ''}</div>
    <p class="hint">Check-in confirms an app interaction, not identity or personal safety.</p>
  </section>`;
}

function shareCard(a) {
  return `<section class="card stack-md"><h2 class="activity-title">Tell your meetup story</h2>
    <p class="hint">${escapeHtml(a.title)} · Optional. Everyone included must approve the text before it appears in Humans Out There. Exact locations are never included.</p>
    <form data-share-form="${escapeHtml(a.id)}" class="stack-sm">
      <label for="story-${escapeHtml(a.id)}">What did you do together?</label>
      <textarea class="textarea" id="story-${escapeHtml(a.id)}" name="reflection" maxlength="1000" required
        placeholder="Ken and I went to the gym. He showed me the equipment, then we had dinner. We're going again next week. Wanna join?!"></textarea>
      <button type="submit" class="btn btn-primary">Share for Approval</button>
      <button type="button" class="btn btn-outline" data-skip="${escapeHtml(a.id)}">Skip</button>
    </form></section>`;
}

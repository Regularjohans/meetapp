import {
  SAFETY_FLAG_REASONS,
  escapeHtml,
  formatDuration,
  formatFriendlyDate,
  safeImageUrl,
} from '../constants.js';
import {
  captureVideoFrame,
  createDemoSimulatedPhoto,
  getDemoGPS,
  requestLiveGPS,
  startCameraStream,
  stopCameraStream,
} from '../safety.js';
import { store } from '../store.js';

let activeCameraStream = null;
let sessionTimerInterval = null;

// Ephemeral handshake state for the currently selected activity check-in
const handshakeState = {
  activityId: null,
  gps: null,
  gpsError: null,
  photoBlob: null,
  photoPreviewUrl: null,
  photoSimulated: false,
  cameraError: null,
  cameraOpen: false,
};

const dismissedMomentActivityIds = new Set();

export function cleanupActiveResources() {
  if (activeCameraStream) {
    stopCameraStream(activeCameraStream);
    activeCameraStream = null;
  }
  handshakeState.cameraOpen = false;
  if (sessionTimerInterval) {
    clearInterval(sessionTimerInterval);
    sessionTimerInterval = null;
  }
}

function resetHandshake(activityId = null) {
  if (activeCameraStream) {
    stopCameraStream(activeCameraStream);
    activeCameraStream = null;
  }
  handshakeState.activityId = activityId;
  handshakeState.gps = null;
  handshakeState.gpsError = null;
  handshakeState.photoBlob = null;
  handshakeState.photoPreviewUrl = null;
  handshakeState.photoSimulated = false;
  handshakeState.cameraError = null;
  handshakeState.cameraOpen = false;
}

export async function renderActive(container, ctx) {
  // Always clean up prior camera stream & timer before rebuilding DOM
  cleanupActiveResources();

  const user = await store.getSessionUser();
  if (!store.isDemoMode() && !user) {
    container.innerHTML = `
      <div>
        <h1 class="section-heading">Active / Check-In</h1>
        <p class="section-sub">Mutual Safety Handshake for in-person meetups. Zero pressure to stay.</p>
      </div>
      <div class="card stack-md">
        <div>
          <h2 class="activity-title">Sign in to manage active meetups</h2>
          <p class="hint" style="margin:4px 0 0;">
            Sign in with your email to view joined activities, lock live GPS, and upload check-in photos to the private Safety Vault.
          </p>
        </div>
        <button type="button" class="btn btn-primary btn-full" id="active-auth-gate-btn">
          Sign in with Email
        </button>
      </div>
    `;
    container.querySelector('#active-auth-gate-btn').addEventListener('click', () => {
      ctx.requireAuth('active');
    });
    return;
  }

  const [activities, moments] = await Promise.all([
    store.listActivities(),
    store.listPublicMoments(),
  ]);

  const joined = activities.filter((a) => Boolean(a.my_participation));
  const activeSessions = joined.filter((a) => a.status === 'active');
  const upcomingOpen = joined.filter((a) => a.status === 'open');
  const completedActivities = joined.filter((a) => a.status === 'completed');

  const momentActivityIds = new Set(moments.map((m) => m.activity_id));
  const pendingShare = completedActivities.filter(
    (a) => !momentActivityIds.has(a.id) && !dismissedMomentActivityIds.has(a.id)
  );

  // If currently inspecting a handshake activity, ensure it still exists & is open
  let handshakeActivity = null;
  if (handshakeState.activityId) {
    handshakeActivity = upcomingOpen.find((a) => a.id === handshakeState.activityId) || null;
    if (!handshakeActivity) {
      resetHandshake(null);
    }
  }

  const firstInPersonReady = upcomingOpen.find((a) => !a.is_phone_call);

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Active / Check-In</h1>
      <p class="section-sub">Mutual Safety Handshake for in-person meetups. Zero pressure to stay.</p>
    </div>

    ${
      store.isDemoMode() && firstInPersonReady && !handshakeActivity && activeSessions.length === 0
        ? `
      <div class="card-peach stack-sm">
        <div class="row-between">
          <strong>Demo Mode · Try the Safety Check-In</strong>
          <span class="pill pill-peach">Private Vault</span>
        </div>
        <p class="hint" style="margin:0;color:var(--accent-ink);">
          Test the live GPS + live camera Safety Handshake on "${escapeHtml(firstInPersonReady.title)}" with fallback demo controls if permissions are unavailable.
        </p>
        <button type="button" class="btn btn-peach btn-sm" data-start-handshake="${escapeHtml(firstInPersonReady.id)}">
          Test Safety Check-In
        </button>
      </div>`
        : ''
    }

    ${activeSessions.map((a) => renderActiveSessionCard(a)).join('')}

    ${handshakeActivity ? renderHandshakeWizard(handshakeActivity) : ''}

    ${pendingShare.map((a) => renderMutualSharePrompt(a)).join('')}

    <h2 class="sub-heading">Upcoming Joined Activities</h2>
    <div class="stack-md">
      ${
        upcomingOpen.length === 0
          ? `<div class="card empty-state">
              ${
                activeSessions.length > 0
                  ? 'You are currently in an active session above.'
                  : !user
                    ? 'Sign in under the Me tab to see your joined activities.'
                    : 'No upcoming joined activities yet. Explore activities to join one.'
              }
            </div>`
          : upcomingOpen.map((a) => renderUpcomingCard(a, user?.id)).join('')
      }
    </div>
  `;

  bindActiveHandlers(container, ctx, activeSessions, handshakeActivity);
}

function renderActiveSessionCard(a) {
  const startedMs = a.started_at ? new Date(a.started_at).getTime() : Date.now();
  const initialSec = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));

  return `
    <section class="card stack-md" style="border-color: var(--primary);">
      <div class="row-between">
        <span class="pill">Active Session</span>
        <span class="pill pill-neutral">${escapeHtml(a.category)}</span>
      </div>

      <div>
        <h2 class="activity-title">${escapeHtml(a.title)}</h2>
        <p class="hint" style="margin:4px 0 0;">
          ${
            a.is_phone_call
              ? 'Phone Call session · No GPS or camera needed'
              : `${escapeHtml(a.city)} · ${escapeHtml(a.meeting_spot || '')}`
          }
        </p>
      </div>

      <div class="card-soft row-between">
        <div>
          <div class="hint">Elapsed time</div>
          <div class="timer-readout" data-session-timer="${startedMs}">${formatDuration(initialSec)}</div>
        </div>
        <div class="hint" style="text-align:right;max-width:170px;">
          ${
            a.is_phone_call
              ? 'Stay as long as it feels good.'
              : 'Safety Vault locked privately (48h auto-delete unless flagged).'
          }
        </div>
      </div>

      <button type="button" class="btn btn-primary btn-full" data-complete-id="${escapeHtml(a.id)}">
        Complete Activity
      </button>

      <div class="field-grid">
        <button type="button" class="btn btn-outline btn-sm" data-walk-away-id="${escapeHtml(a.id)}">
          Walk Away / End Early
        </button>
        <button type="button" class="btn btn-danger-outline btn-sm" data-flag-id="${escapeHtml(a.id)}">
          Flag Safety Issue
        </button>
      </div>
    </section>
  `;
}

function renderUpcomingCard(a, currentUserId) {
  const myCheckedIn = a.my_participation?.status === 'checked_in';
  const partner = a.participants?.find((p) => p.user_id !== currentUserId);
  const partnerCheckedIn = partner?.status === 'checked_in';

  return `
    <article class="card stack-sm">
      <div class="row-between">
        <span class="pill ${a.is_phone_call ? 'pill-peach' : ''}">${escapeHtml(a.category)}</span>
        <span class="hint">${escapeHtml(formatFriendlyDate(a.activity_date))} · ${escapeHtml(a.start_time)}–${escapeHtml(a.end_time)}</span>
      </div>

      <h3 class="activity-title">${escapeHtml(a.title)}</h3>
      <div class="activity-meta">
        <span>${a.is_phone_call ? 'Phone call · Any city' : `${escapeHtml(a.city)} · ${escapeHtml(a.meeting_spot || '')}`}</span>
        <span>${a.participant_count} / ${a.max_people} humans joined</span>
      </div>

      ${
        !a.is_phone_call && myCheckedIn
          ? `
        <div class="card-soft stack-sm">
          <div class="checklist-row">
            <span>You (GPS + Safety Vault photo)</span>
            <strong style="color:var(--primary);">Checked in</strong>
          </div>
          <div class="checklist-row">
            <span>Partner (${escapeHtml(partner?.display_name || 'Waiting for partner')})</span>
            <strong>${partnerCheckedIn ? 'Checked in' : 'Waiting...'}</strong>
          </div>
          ${
            store.isDemoMode() && !partnerCheckedIn
              ? `<button type="button" class="btn btn-peach btn-sm" data-sim-partner-checkin="${escapeHtml(a.id)}">
                  Simulate Partner Check-In (Demo)
                </button>`
              : ''
          }
        </div>`
          : ''
      }

      <div class="row-between" style="padding-top:6px;">
        ${
          a.is_phone_call
            ? `<button type="button" class="btn btn-primary btn-sm" data-start-phone="${escapeHtml(a.id)}">Start Phone Call</button>`
            : myCheckedIn
              ? `<span class="hint">Waiting for mutual check-in to start timer</span>`
              : `<button type="button" class="btn btn-primary btn-sm" data-start-handshake="${escapeHtml(a.id)}">Start Safety Check-In</button>`
        }
        <button type="button" class="btn btn-outline btn-sm" data-leave-id="${escapeHtml(a.id)}">Leave</button>
      </div>
    </article>
  `;
}

function renderHandshakeWizard(a) {
  const gpsOk = Boolean(handshakeState.gps);
  const photoOk = Boolean(handshakeState.photoBlob);
  const isDemo = store.isDemoMode();

  return `
    <section class="card stack-md" style="border-color: var(--primary);">
      <div class="row-between">
        <span class="pill">Safety Handshake</span>
        <button type="button" class="btn btn-outline btn-sm" id="handshake-cancel-btn">Close</button>
      </div>

      <div>
        <h2 class="activity-title">${escapeHtml(a.title)}</h2>
        <p class="hint" style="margin:4px 0 0;">
          Both participants lock live GPS and capture a live photo of who they are meeting.
          Photos go <strong>only</strong> to the private <code>safety-vault</code> bucket (auto-deleted after 48h unless flagged) and are never shown publicly.
        </p>
      </div>

      <!-- Step 1: GPS -->
      <div class="handshake-step ${gpsOk ? 'is-done' : ''}">
        <div class="row-between">
          <strong>1. Lock live GPS</strong>
          <span class="pill ${gpsOk ? '' : 'pill-neutral'}">${gpsOk ? 'Locked' : 'Required'}</span>
        </div>

        ${
          gpsOk
            ? `<div class="hint">
                Coordinates locked: <code>${handshakeState.gps.lat}, ${handshakeState.gps.lng}</code>
                ${handshakeState.gps.simulated ? ' (Demo simulated)' : ` (±${handshakeState.gps.accuracy}m)`}
              </div>`
            : `<button type="button" class="btn btn-secondary btn-sm" id="btn-lock-gps">
                ${handshakeState.gpsError ? 'Retry GPS Lock' : 'Lock Live GPS'}
              </button>`
        }

        ${
          handshakeState.gpsError
            ? `<div class="card-danger stack-sm">
                <strong>${escapeHtml(handshakeState.gpsError.title)}</strong>
                <span class="hint" style="color:var(--text);">${escapeHtml(handshakeState.gpsError.recovery)}</span>
                ${
                  isDemo
                    ? `<button type="button" class="btn btn-peach btn-sm" id="btn-demo-gps">
                        Use Simulated GPS (Demo Mode)
                      </button>`
                    : ''
                }
              </div>`
            : isDemo && !gpsOk
              ? `<button type="button" class="btn btn-outline btn-sm" id="btn-demo-gps">
                  Use Simulated GPS (Demo Mode)
                </button>`
              : ''
        }
      </div>

      <!-- Step 2: Live Camera Photo -->
      <div class="handshake-step ${photoOk ? 'is-done' : ''}">
        <div class="row-between">
          <strong>2. Live photo of person you are meeting</strong>
          <span class="pill ${photoOk ? '' : 'pill-neutral'}">${photoOk ? 'Captured' : 'Required'}</span>
        </div>

        ${
          photoOk
            ? `
          <div class="camera-box">
            ${safeImageUrl(handshakeState.photoPreviewUrl) ? `<img src="${escapeHtml(safeImageUrl(handshakeState.photoPreviewUrl))}" alt="Private safety vault capture preview" />` : ''}
          </div>
          <div class="row-between">
            <span class="hint">Stored locally until submitted to private safety-vault.</span>
            <button type="button" class="btn btn-outline btn-sm" id="btn-retake-photo">Retake</button>
          </div>`
            : `
          <div id="camera-live-wrap" class="${handshakeState.cameraOpen ? '' : 'hidden'} stack-sm">
            <div class="camera-box">
              <video id="handshake-video" playsinline muted autoplay></video>
            </div>
            <button type="button" class="btn btn-primary btn-full" id="btn-capture-frame">
              Capture Partner Photo
            </button>
          </div>
          ${
            !handshakeState.cameraOpen
              ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-open-camera">
                  ${handshakeState.cameraError ? 'Retry Camera' : 'Open Live Camera'}
                </button>`
              : ''
          }`
        }

        ${
          handshakeState.cameraError
            ? `<div class="card-danger stack-sm">
                <strong>${escapeHtml(handshakeState.cameraError.title)}</strong>
                <span class="hint" style="color:var(--text);">${escapeHtml(handshakeState.cameraError.recovery)}</span>
                ${
                  isDemo
                    ? `<button type="button" class="btn btn-peach btn-sm" id="btn-demo-photo">
                        Use Simulated Capture (Demo Mode)
                      </button>`
                    : ''
                }
              </div>`
            : isDemo && !photoOk && !handshakeState.cameraOpen
              ? `<button type="button" class="btn btn-outline btn-sm" id="btn-demo-photo">
                  Use Simulated Capture (Demo Mode)
                </button>`
              : ''
        }
      </div>

      <!-- Step 3: Submit -->
      <button
        type="button"
        class="btn btn-primary btn-full"
        id="btn-submit-handshake"
        ${gpsOk && photoOk ? '' : 'disabled'}
      >
        Submit Check-In to Private Safety Vault
      </button>
    </section>
  `;
}

function renderMutualSharePrompt(a) {
  return `
    <section class="card stack-md" style="border-color: var(--accent);">
      <div class="row-between">
        <span class="pill pill-peach">Completed · Optional Share</span>
        <button type="button" class="btn btn-outline btn-sm" data-skip-share="${escapeHtml(a.id)}">Skip</button>
      </div>
      <div>
        <h2 class="activity-title">Share to "Humans Out There"?</h2>
        <p class="hint" style="margin:4px 0 0;">
          For <strong>${escapeHtml(a.title)}</strong>. Separate from the Safety Vault — this only publishes publicly once mutual consent is recorded.
        </p>
      </div>

      <form class="stack-sm" data-share-form="${escapeHtml(a.id)}">
        <div class="field">
          <label class="label" for="share-reflection-${escapeHtml(a.id)}">Short reflection</label>
          <textarea
            id="share-reflection-${escapeHtml(a.id)}"
            class="textarea"
            name="reflection"
            maxlength="280"
            required
            placeholder="How did it feel to step away from screens and meet?"
          ></textarea>
        </div>

        <div class="field">
          <label class="label" for="share-snapshot-${escapeHtml(a.id)}">Optional public snapshot (never uses safety-vault photo)</label>
          <input id="share-snapshot-${escapeHtml(a.id)}" class="input" type="file" name="snapshot" accept="image/*" />
        </div>

        <button type="submit" class="btn btn-primary btn-full">
          Record My Consent & Send to Partner
        </button>
      </form>
    </section>
  `;
}

function bindActiveHandlers(container, ctx, activeSessions, handshakeActivity) {
  // Live session elapsed timer
  const timerEls = container.querySelectorAll('[data-session-timer]');
  if (timerEls.length > 0) {
    sessionTimerInterval = setInterval(() => {
      timerEls.forEach((el) => {
        const startMs = Number(el.getAttribute('data-session-timer'));
        const elapsed = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
        el.textContent = formatDuration(elapsed);
      });
    }, 1000);
  }

  // Open handshake wizard
  container.querySelectorAll('[data-start-handshake]').forEach((btn) => {
    btn.addEventListener('click', () => {
      resetHandshake(btn.getAttribute('data-start-handshake'));
      renderActive(container, ctx);
    });
  });

  // Start Phone Call directly (no GPS or camera)
  container.querySelectorAll('[data-start-phone]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await store.startPhoneCallSession(btn.getAttribute('data-start-phone'));
        ctx.showToast('Phone call session started.');
        renderActive(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Could not start phone call.', true);
        btn.disabled = false;
      }
    });
  });

  // Leave upcoming
  container.querySelectorAll('[data-leave-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await store.leaveActivity(btn.getAttribute('data-leave-id'));
        ctx.showToast('Left activity.');
        renderActive(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Could not leave activity.', true);
        btn.disabled = false;
      }
    });
  });

  // Demo: Simulate partner check-in
  container.querySelectorAll('[data-sim-partner-checkin]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await store.simulatePartnerCheckIn(btn.getAttribute('data-sim-partner-checkin'));
        ctx.showToast('Both participants checked in! Session is now active.');
        renderActive(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Could not simulate partner check-in.', true);
        btn.disabled = false;
      }
    });
  });

  // Complete session
  container.querySelectorAll('[data-complete-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await store.completeActivity(btn.getAttribute('data-complete-id'));
        ctx.showToast('Activity completed! Thank you for showing up.');
        renderActive(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Could not complete activity.', true);
        btn.disabled = false;
      }
    });
  });

  // Walk Away / End Early
  container.querySelectorAll('[data-walk-away-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-walk-away-id');
      ctx.showModal(`
        <h3 class="modal-title">Walk Away / End Early</h3>
        <p class="section-sub">
          You never owe anyone an explanation. Ending early closes this session quietly with zero penalty.
        </p>
        <div class="row-between" style="margin-top:16px;">
          <button type="button" class="btn btn-outline" id="modal-cancel">Stay</button>
          <button type="button" class="btn btn-primary" id="modal-confirm-walk">End Session Now</button>
        </div>
      `);
      document.getElementById('modal-cancel').onclick = () => ctx.closeModal();
      document.getElementById('modal-confirm-walk').onclick = async () => {
        try {
          await store.walkAwayActivity(id);
          ctx.closeModal();
          ctx.showToast('Session ended early. Take care of yourself.');
          renderActive(container, ctx);
        } catch (err) {
          ctx.showToast(err.message || 'Failed to end session.', true);
        }
      };
    });
  });

  // Flag Safety Issue
  container.querySelectorAll('[data-flag-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-flag-id');
      ctx.showModal(`
        <h3 class="modal-title">Flag Safety Issue</h3>
        <p class="section-sub">
          Safety-vault check-in evidence for this session will be preserved beyond 48 hours for review.
        </p>
        <form id="safety-flag-form" class="stack-md" style="margin-top:12px;">
          <div class="field">
            <label class="label" for="flag-reason">What happened?</label>
            <select id="flag-reason" class="select" name="reason" required>
              ${SAFETY_FLAG_REASONS.map((r) => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label class="label" for="flag-details">Optional details</label>
            <textarea id="flag-details" class="textarea" name="details" maxlength="500" placeholder="Add context if helpful..."></textarea>
          </div>
          <label class="row-wrap" style="font-size:0.86rem;">
            <input type="checkbox" name="end_session" checked />
            <span>End this activity session immediately</span>
          </label>
          <div class="row-between">
            <button type="button" class="btn btn-outline" id="flag-cancel">Cancel</button>
            <button type="submit" class="btn btn-danger">Submit Safety Flag</button>
          </div>
        </form>
      `);
      document.getElementById('flag-cancel').onclick = () => ctx.closeModal();
      document.getElementById('safety-flag-form').onsubmit = async (e) => {
        e.preventDefault();
        const form = e.target;
        try {
          await store.flagSafetyIssue(id, {
            reason: form.reason.value,
            details: form.details.value,
            endSession: form.end_session.checked,
          });
          ctx.closeModal();
          ctx.showToast('Safety issue flagged & vault evidence preserved.', true);
          renderActive(container, ctx);
        } catch (err) {
          ctx.showToast(err.message || 'Could not submit safety flag.', true);
        }
      };
    });
  });

  // Handshake wizard bindings
  if (handshakeActivity) {
    const cancelBtn = container.querySelector('#handshake-cancel-btn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        resetHandshake(null);
        renderActive(container, ctx);
      });
    }

    const gpsBtn = container.querySelector('#btn-lock-gps');
    if (gpsBtn) {
      gpsBtn.addEventListener('click', async () => {
        gpsBtn.disabled = true;
        gpsBtn.textContent = 'Locking GPS...';
        handshakeState.gpsError = null;
        try {
          handshakeState.gps = await requestLiveGPS();
          renderActive(container, ctx);
        } catch (err) {
          handshakeState.gpsError = err;
          renderActive(container, ctx);
        }
      });
    }

    const demoGpsBtn = container.querySelector('#btn-demo-gps');
    if (demoGpsBtn && store.isDemoMode()) {
      demoGpsBtn.addEventListener('click', () => {
        handshakeState.gps = getDemoGPS(handshakeActivity.city);
        handshakeState.gpsError = null;
        renderActive(container, ctx);
      });
    }

    const openCamBtn = container.querySelector('#btn-open-camera');
    if (openCamBtn) {
      openCamBtn.addEventListener('click', async () => {
        openCamBtn.disabled = true;
        handshakeState.cameraError = null;
        const wrap = container.querySelector('#camera-live-wrap');
        const videoEl = container.querySelector('#handshake-video');
        wrap.classList.remove('hidden');
        try {
          activeCameraStream = await startCameraStream(videoEl);
          handshakeState.cameraOpen = true;
          openCamBtn.classList.add('hidden');
        } catch (err) {
          wrap.classList.add('hidden');
          handshakeState.cameraOpen = false;
          handshakeState.cameraError = err;
          renderActive(container, ctx);
        }
      });
    }

    const captureBtn = container.querySelector('#btn-capture-frame');
    if (captureBtn) {
      captureBtn.addEventListener('click', async () => {
        const videoEl = container.querySelector('#handshake-video');
        const { blob, dataUrl } = await captureVideoFrame(videoEl);
        stopCameraStream(activeCameraStream);
        activeCameraStream = null;
        handshakeState.cameraOpen = false;
        handshakeState.photoBlob = blob;
        handshakeState.photoPreviewUrl = dataUrl;
        handshakeState.photoSimulated = false;
        renderActive(container, ctx);
      });
    }

    const retakeBtn = container.querySelector('#btn-retake-photo');
    if (retakeBtn) {
      retakeBtn.addEventListener('click', () => {
        handshakeState.photoBlob = null;
        handshakeState.photoPreviewUrl = null;
        handshakeState.cameraError = null;
        renderActive(container, ctx);
      });
    }

    const demoPhotoBtn = container.querySelector('#btn-demo-photo');
    if (demoPhotoBtn && store.isDemoMode()) {
      demoPhotoBtn.addEventListener('click', async () => {
        const { blob, dataUrl } = await createDemoSimulatedPhoto(
          handshakeActivity.host_name,
          handshakeActivity.city
        );
        handshakeState.photoBlob = blob;
        handshakeState.photoPreviewUrl = dataUrl;
        handshakeState.photoSimulated = true;
        handshakeState.cameraError = null;
        renderActive(container, ctx);
      });
    }

    const submitHandshakeBtn = container.querySelector('#btn-submit-handshake');
    if (submitHandshakeBtn) {
      submitHandshakeBtn.addEventListener('click', async () => {
        submitHandshakeBtn.disabled = true;
        try {
          await store.submitCheckIn(handshakeActivity.id, {
            lat: handshakeState.gps.lat,
            lng: handshakeState.gps.lng,
            photoBlob: handshakeState.photoBlob,
            simulated: handshakeState.photoSimulated,
          });
          resetHandshake(null);
          ctx.showToast('Checked in! Safety photo sent to private safety-vault.');
          renderActive(container, ctx);
        } catch (err) {
          ctx.showToast(err.message || 'Check-in failed.', true);
          submitHandshakeBtn.disabled = false;
        }
      });
    }
  }

  // Mutual Share Prompt handlers
  container.querySelectorAll('[data-skip-share]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dismissedMomentActivityIds.add(btn.getAttribute('data-skip-share'));
      renderActive(container, ctx);
    });
  });

  container.querySelectorAll('[data-share-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const actId = form.getAttribute('data-share-form');
      const reflection = form.reflection.value;
      const file = form.snapshot.files?.[0] || null;
      const submitBtn = form.querySelector('button[type="submit"]');
      submitBtn.disabled = true;

      try {
        let photoDataUrl = null;
        let photoBlob = null;
        if (file) {
          const resized = await resizeImageFile(file);
          photoDataUrl = resized.dataUrl;
          photoBlob = resized.blob;
        }
        await store.createPublicMoment(actId, { reflection, photoDataUrl, photoBlob });
        ctx.showToast('Saved! It will publish once your partner also consents.');
        ctx.navigate('feed');
      } catch (err) {
        ctx.showToast(err.message || 'Could not save moment.', true);
        submitBtn.disabled = false;
      }
    });
  });
}

function resizeImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, 1080 / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        canvas.toBlob((blob) => resolve({ dataUrl, blob }), 'image/jpeg', 0.82);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}


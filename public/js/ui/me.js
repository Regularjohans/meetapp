import { unregisterNativeNotifications, getNativeNotificationStatus, registerPushAfterJoin } from '../notifications.js';
import { escapeHtml } from '../constants.js';
import { store } from '../store.js';
import { mountCategoryPicker, cleanupCategoryPickers } from './category-picker.js';
import { SHARE_ICON, renderAvatar, shareApp } from './activity-actions.js';
import { DISTANCE_SLIDER_STOPS, distanceStopToIndex, formatDistanceRadius, getAreaFilter, hasUserLocation, saveAreaFilter, describeAreaFilter } from '../distance-filter.js';
import { requestLiveGPS } from '../safety.js';

function formatNotifSummary(prefs) {
  if (!prefs) return 'Unavailable';
  if (!prefs.enabled) return 'Off';
  if (prefs.new_activities && prefs.new_posts) return 'On · Activities & Posts';
  if (prefs.new_activities) return 'On · Activities';
  if (prefs.new_posts) return 'On · Posts';
  return 'On · Your plans';
}

function formatAreaPill(filter, homeCity) {
  const area = hasUserLocation(filter)
    ? (filter.source === 'gps' ? 'My location' : 'Chosen pin')
    : (String(homeCity || '').trim() || 'Your area');
  return `${area} · ${formatDistanceRadius(filter?.radiusKm)}`;
}

export async function renderMe(container, ctx) {
  cleanupCategoryPickers();
  const user = await store.getSessionUser();
  if (!store.isDemoMode() && !user) {
    container.innerHTML = renderLiveSignInCard();
    bindLiveSignIn(container, ctx);
    return;
  }
  const [profile, blockedUsers, appInfo, preferences, phoneStatus, activities, moments] = await Promise.all([
    user ? store.getProfile() : Promise.resolve(null),
    user ? store.listBlockedUsers() : Promise.resolve([]),
    window.Capacitor?.isNativePlatform?.()
      ? window.Capacitor.Plugins.App.getInfo().catch(() => null)
      : Promise.resolve(null),
    user ? store.getNotificationPreferences().catch(() => null) : null,
    user ? getNativeNotificationStatus(store).catch(() => ({ status: 'unavailable' })) : { status: 'unavailable' },
    user || store.isDemoMode() ? store.listActivities().catch(() => []) : Promise.resolve([]),
    user || store.isDemoMode() ? store.listPublicMoments().catch(() => []) : Promise.resolve([]),
  ]);
  const isDemo = store.isDemoMode();
  const areaFilter = getAreaFilter();
  const uid = user?.id || profile?.id;
  const hostedCount = activities.filter(a => a.creator_id === uid).length;
  const joinedCount = activities.filter(a => a.creator_id !== uid && a.my_participation && !['left', 'walked_away'].includes(a.my_participation.status)).length;
  const postsCount = moments.filter(m => m.author_id === uid && m.is_published).length;

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Me</h1>
      <p class="section-sub">Your account. Your details.</p>
    </div>


    ${
      !isDemo && !user
        ? renderLiveSignInCard()
        : `
      <div class="card profile-hero-card stack-md">
        <div class="profile-hero-row">
          ${renderAvatar(profile?.display_name || 'You', 'lg')}
          <div>
            <h2 class="activity-title">${escapeHtml(profile?.display_name || 'You’re signed in')}</h2>
            <p class="hint compact-copy">${escapeHtml(profile?.home_city || 'Ready for your next meetup.')}</p>
          </div>
        </div>
        <div class="profile-stats-grid" role="group" aria-label="Your activity summary">
          <div class="profile-stat-tile"><strong>${hostedCount}</strong><span>Hosted</span></div>
          <div class="profile-stat-tile"><strong>${joinedCount}</strong><span>Joined</span></div>
          <div class="profile-stat-tile"><strong>${postsCount}</strong><span>Posts</span></div>
        </div>
        <div class="profile-hero-actions">
          <button type="button" id="me-meetups" class="btn btn-primary">My meetups</button>
          <button type="button" id="me-share-app" class="btn btn-outline inline-icon-btn">${SHARE_ICON}<span>Share app</span></button>
        </div>
      </div>
      <details class="disclosure card">
        <summary class="me-disclosure-summary"><span>Edit profile</span><span class="me-row-preview">${escapeHtml(profile?.display_name || 'Set name')}</span></summary>
      <form id="me-profile-form" class="stack-md disclosure-body">
        <div class="field">
          <label class="label" for="me-display-name">Display name</label>
          <input
            id="me-display-name"
            class="input"
            name="display_name"
            type="text"
            maxlength="40"
            required
            value="${escapeHtml(profile?.display_name || '')}"
            placeholder="First name or nickname"
          />
        </div>

        <div class="field">
          <label class="label" for="me-home-city">Home city</label>
          <input
            id="me-home-city"
            class="input"
            name="home_city"
            type="text"
            maxlength="50"
            required
            value="${escapeHtml(profile?.home_city || '')}"
            placeholder="e.g. Oslo"
          />
        </div>

        <button type="submit" class="btn btn-primary btn-full">Save Profile</button>
      </form>
      </details>
      <details class="disclosure card" id="me-notifications">
        <summary class="me-disclosure-summary"><span>Notifications</span><span class="me-row-preview${preferences?.enabled ? ' is-on' : ''}" id="me-notif-summary-pill">${escapeHtml(formatNotifSummary(preferences))}</span></summary>
        <div class="disclosure-body stack-md">
          ${preferences ? `<form id="me-notification-form" class="stack-md">
            <fieldset id="me-notification-fields" class="stack-md" style="border:0;padding:0;margin:0;min-width:0">
              <label class="toggle-row" for="me-notification-enabled"><span class="label">All notifications</span><span class="switch"><input id="me-notification-enabled" type="checkbox" ${preferences.enabled ? 'checked' : ''} /><span class="slider" aria-hidden="true"></span></span></label>
              <fieldset id="me-notification-options" class="stack-md" style="border:0;padding:0;margin:0;min-width:0" ${preferences.enabled ? '' : 'disabled'}>
                <label class="toggle-row" for="me-notification-activities"><span class="label">New activities</span><span class="switch"><input id="me-notification-activities" type="checkbox" ${preferences.new_activities ? 'checked' : ''} /><span class="slider" aria-hidden="true"></span></span></label>
                <fieldset id="me-notification-categories" class="stack-sm" style="border:0;padding:0;margin:0;min-width:0" ${preferences.new_activities ? '' : 'disabled'}>
                  <div id="me-notification-category-picker"></div>
                  <p id="me-notification-category-hint" class="hint compact-copy"></p>
                </fieldset>
                <label class="toggle-row" for="me-notification-posts"><span class="label">New posts</span><span class="switch"><input id="me-notification-posts" type="checkbox" ${preferences.new_posts ? 'checked' : ''} /><span class="slider" aria-hidden="true"></span></span></label>
              </fieldset>
            </fieldset>
            <p id="me-notification-error" class="hint comments-error compact-copy hidden" role="alert"></p>
            <button type="submit" id="me-notification-save" class="btn btn-primary btn-full">Save preferences</button>
          </form>` : '<p class="hint compact-copy">Could not load notification settings.</p><button type="button" id="me-notification-retry" class="btn btn-outline btn-sm">Try again</button>'}
          ${!['unavailable', 'signed-out', 'granted'].includes(phoneStatus.status) ? `<div class="stack-sm" id="me-phone-notifications">
            <p id="me-phone-status" class="hint compact-copy">${phoneStatus.status === 'denied' ? 'Allow notifications for Wanna Join? in your phone’s settings.' : ''}</p>
            ${phoneStatus.status === 'denied' ? '' : '<button type="button" id="me-enable-phone-notifications" class="btn btn-outline btn-sm">Enable phone notifications</button>'}
          </div>` : ''}
        </div>
      </details>
      <details class="disclosure card" id="me-area-filter" ${ctx.params?.openSection === 'area' ? 'open' : ''}>
        <summary class="me-disclosure-summary"><span>Area &amp; distance</span><span class="me-row-preview" id="me-area-summary-pill">${escapeHtml(formatAreaPill(areaFilter, profile?.home_city))}</span></summary>
        <div class="disclosure-body stack-md">
          <p class="hint compact-copy" id="me-area-summary">Applies to both Activities and Posts: ${escapeHtml(describeAreaFilter(areaFilter, profile?.home_city))}</p>
          <div class="field">
            <div class="distance-bar-header">
              <label class="distance-bar-label" for="me-distance-slider">
                <span>Max distance</span>
                <strong id="me-distance-value">${escapeHtml(formatDistanceRadius(areaFilter.radiusKm))}</strong>
              </label>
            </div>
            <input
              id="me-distance-slider"
              class="distance-slider"
              type="range"
              min="0"
              max="${DISTANCE_SLIDER_STOPS.length - 1}"
              step="1"
              value="${distanceStopToIndex(areaFilter.radiusKm)}"
              aria-valuetext="${escapeHtml(formatDistanceRadius(areaFilter.radiusKm))}"
            />
          </div>
          <div class="row-wrap">
            <button type="button" id="me-area-gps-btn" class="btn btn-primary btn-sm">Use my location</button>
            <button type="button" id="me-area-map-btn" class="btn btn-outline btn-sm">${areaFilter.lat != null && areaFilter.source !== 'gps' ? 'Change area pin' : 'Choose area on map'}</button>
            ${hasUserLocation(areaFilter) ? `<button type="button" id="me-area-clear-pin" class="btn btn-outline btn-sm">${areaFilter.source === 'gps' ? 'Turn off location' : 'Clear pin'}</button>` : ''}
          </div>
          <p id="me-area-gps-error" class="hint comments-error compact-copy hidden" role="alert"></p>
        </div>
      </details>
    `
    }

    <div class="me-account-group stack-sm">
    ${
      isDemo
        ? `
      <div class="card stack-sm">
        <div class="row-between">
          <strong>Demo Mode Storage</strong>
          <span class="pill pill-peach">Local</span>
        </div>
        <p class="hint" style="margin:0;">
          All activities, Safety Check-Ins, and public moments are stored in your browser's localStorage.
        </p>
        <button type="button" id="btn-reset-demo" class="btn btn-outline btn-sm">
          Reset Demo Data
        </button>
      </div>`
        : user
          ? `
      <div class="card row-between">
        <div>
          <div class="label">Signed in</div>
          <div class="hint">${escapeHtml(user.email || 'Authenticated user')}</div>
        </div>
        <button type="button" id="btn-sign-out" class="btn btn-outline btn-sm">Sign Out</button>
      </div>`
          : ''
    }

    ${
      blockedUsers.length > 0
        ? `
      <div class="card stack-sm">
        <div class="row-between">
          <strong>Blocked people</strong>
          <span class="pill pill-neutral">${blockedUsers.length}</span>
        </div>
        <div class="stack-sm">
          ${blockedUsers
            .map(
              (b) => `
            <div class="checklist-row">
              <span>${escapeHtml(b.display_name || 'Human')}</span>
              <button type="button" class="btn btn-outline btn-sm" data-unblock-id="${escapeHtml(b.blocked_id)}">
                Unblock
              </button>
            </div>`
            )
            .join('')}
        </div>
      </div>`
        : ''
    }

    <div class="card stack-sm">
      <strong>Privacy &amp; terms</strong>
      <div class="row-wrap">
        <a href="./legal/privacy.html" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none;">
          Privacy Policy
        </a>
        <a href="./legal/terms.html" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none;">
          Terms &amp; Guidelines
        </a>
      </div>
    </div>

    ${
      user
        ? `
      <details class="disclosure card">
        <summary>Delete account</summary>
        <div class="stack-sm disclosure-body">
        <p class="hint" style="margin:0;">
          Permanently remove your Wanna Join? account, profile, posted activities, and stories.
        </p>
        <button type="button" id="btn-delete-account" class="btn btn-danger-outline btn-sm">
          Delete My Account
        </button>
        </div>
      </details>`
        : ''
    }
    </div>
    ${appInfo ? `<p class="hint">Version ${escapeHtml(appInfo.version)} (build ${escapeHtml(appInfo.build)})</p>` : ''}
  `;

  const meetupsBtn = container.querySelector('#me-meetups');
  if (meetupsBtn) meetupsBtn.onclick = () => ctx.navigate('active');
  const shareAppBtn = container.querySelector('#me-share-app');
  if (shareAppBtn) shareAppBtn.onclick = () => shareApp(ctx);

  if (ctx.params?.openSection === 'area') {
    container.querySelector('#me-area-filter')?.scrollIntoView({ block: 'start' });
  }

  const notificationForm = container.querySelector('#me-notification-form');
  if (notificationForm) {
    const categories = new Set(preferences.activity_categories || []);
    const enabled = container.querySelector('#me-notification-enabled');
    const activities = container.querySelector('#me-notification-activities');
    const posts = container.querySelector('#me-notification-posts');
    const options = container.querySelector('#me-notification-options');
    const categoryFields = container.querySelector('#me-notification-categories');
    const hint = container.querySelector('#me-notification-category-hint');
    const updateHint = () => { hint.textContent = categories.size ? 'Any selected category.' : 'All categories.'; };
    mountCategoryPicker(container.querySelector('#me-notification-category-picker'), {
      id: 'me-notification-category', selected: categories, label: 'Choose categories', limit: () => 500, clearable: true, onChange: updateHint,
    });
    const updateEnabled = () => { options.disabled = !enabled.checked; categoryFields.disabled = !activities.checked; };
    enabled.onchange = updateEnabled; activities.onchange = updateEnabled; updateHint();
    notificationForm.onsubmit = async event => {
      event.preventDefault();
      const button = container.querySelector('#me-notification-save');
      if (button.disabled) return;
      const fields = container.querySelector('#me-notification-fields');
      const error = container.querySelector('#me-notification-error');
      button.disabled = true; fields.disabled = true; error.classList.add('hidden');
      try {
        const nextPrefs = { enabled: enabled.checked, new_activities: activities.checked,
          new_posts: posts.checked, activity_categories: [...categories] };
        await store.setNotificationPreferences(nextPrefs);
        const notifPill = container.querySelector('#me-notif-summary-pill');
        if (notifPill) {
          notifPill.textContent = formatNotifSummary(nextPrefs);
          notifPill.classList.toggle('is-on', Boolean(nextPrefs.enabled));
        }
        ctx.showToast('Notification preferences saved.');
      } catch (err) {
        error.textContent = err.message || 'Could not save notification preferences. Try again.';
        error.classList.remove('hidden');
      } finally { button.disabled = false; fields.disabled = false; updateEnabled(); }
    };
  }
  const retryNotifications = container.querySelector('#me-notification-retry');
  if (retryNotifications) retryNotifications.onclick = () => renderMe(container, ctx);
  const enablePhone = container.querySelector('#me-enable-phone-notifications');
  if (enablePhone) enablePhone.onclick = async () => {
    enablePhone.disabled = true;
    const status = container.querySelector('#me-phone-status');
    try {
      const result = await registerPushAfterJoin(store);
      if (result.status === 'registered') {
        container.querySelector('#me-phone-notifications').classList.add('hidden');
      } else if (result.status === 'disabled') status.textContent = 'Turn on notifications above and save first.';
      else if (result.status === 'denied') status.textContent = 'Allow notifications for Wanna Join? in your phone’s settings.';
      else status.textContent = 'Could not enable phone notifications. Try again.';
    } catch { status.textContent = 'Could not enable phone notifications. Try again.'; }
    finally { enablePhone.disabled = false; }
  };

  const profileForm = container.querySelector('#me-profile-form');
  if (profileForm) {
    profileForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = profileForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        await store.updateProfile({
          display_name: profileForm.display_name.value,
          home_city: profileForm.home_city.value,
        });
        ctx.refreshProfileBadge?.();
        ctx.showToast('Profile saved.');
        renderMe(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Could not save profile.', true);
        btn.disabled = false;
      }
    });
  }

  const resetBtn = container.querySelector('#btn-reset-demo');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      store.resetDemo();
      ctx.showToast('Demo data restored to initial 6 activities.');
      renderMe(container, ctx);
    });
  }

  const distanceSlider = container.querySelector('#me-distance-slider');
  const distanceValue = container.querySelector('#me-distance-value');
  if (distanceSlider && distanceValue) {
    const syncMeSlider = (radiusKm) => {
      const maxIndex = DISTANCE_SLIDER_STOPS.length - 1;
      const pct = (Number(distanceSlider.value) / maxIndex) * 100;
      const label = formatDistanceRadius(radiusKm);
      distanceSlider.style.setProperty('--slider-pct', `${pct}%`);
      distanceSlider.setAttribute('aria-valuetext', label);
      distanceValue.textContent = label;
    };
    syncMeSlider(areaFilter.radiusKm);
    distanceSlider.addEventListener('input', () => {
      const nextRadius = DISTANCE_SLIDER_STOPS[Number(distanceSlider.value)] ?? null;
      const updated = saveAreaFilter({ ...getAreaFilter(), radiusKm: nextRadius });
      syncMeSlider(updated.radiusKm);
      const summary = container.querySelector('#me-area-summary');
      if (summary) summary.textContent = `Applies to both Activities and Posts: ${describeAreaFilter(updated, profile?.home_city)}`;
      const areaPill = container.querySelector('#me-area-summary-pill');
      if (areaPill) areaPill.textContent = formatAreaPill(updated, profile?.home_city);
    });
  }

  const areaGpsBtn = container.querySelector('#me-area-gps-btn');
  const areaGpsError = container.querySelector('#me-area-gps-error');
  if (areaGpsBtn) {
    areaGpsBtn.addEventListener('click', async () => {
      if (areaGpsBtn.disabled) return;
      areaGpsBtn.disabled = true;
      areaGpsBtn.textContent = 'Locating…';
      areaGpsError?.classList.add('hidden');
      try {
        const gps = await requestLiveGPS();
        if (!areaGpsBtn.isConnected) return;
        saveAreaFilter({ ...getAreaFilter(), lat: gps.lat, lng: gps.lng, source: 'gps' });
        ctx.showToast('Location saved.');
        renderMe(container, ctx);
      } catch (err) {
        if (!areaGpsBtn.isConnected) return;
        if (areaGpsError) {
          areaGpsError.textContent = [err?.title || err?.message || 'Could not get your location.', err?.recovery].filter(Boolean).join('. ');
          areaGpsError.classList.remove('hidden');
        }
        areaGpsBtn.disabled = false;
        areaGpsBtn.textContent = 'Use my location';
      }
    });
  }

  const areaMapBtn = container.querySelector('#me-area-map-btn');
  if (areaMapBtn) {
    areaMapBtn.addEventListener('click', async () => {
      if (areaMapBtn.disabled) return;
      areaMapBtn.disabled = true;
      try {
        const { chooseMeetingPoint } = await import('./meeting-map.js');
        if (!areaMapBtn.isConnected) return;
        const current = getAreaFilter();
        const initialPin = current.lat != null && current.lng != null ? { lat: current.lat, lng: current.lng } : null;
        const pin = await chooseMeetingPoint({ initialPin, ctx, isCurrent: () => areaMapBtn.isConnected });
        if (pin && areaMapBtn.isConnected) {
          saveAreaFilter({ ...current, lat: pin.lat, lng: pin.lng });
          ctx.showToast('Area center saved.');
          renderMe(container, ctx);
        }
      } catch (err) {
        if (areaMapBtn.isConnected) ctx.showToast(err?.message || 'Could not open the map. Please try again.', true);
      } finally {
        if (areaMapBtn.isConnected) areaMapBtn.disabled = false;
      }
    });
  }

  const clearPinBtn = container.querySelector('#me-area-clear-pin');
  if (clearPinBtn) {
    clearPinBtn.addEventListener('click', () => {
      const current = getAreaFilter();
      saveAreaFilter({ ...current, lat: null, lng: null });
      ctx.showToast(current.source === 'gps' ? 'Location turned off.' : 'Area pin cleared.');
      renderMe(container, ctx);
    });
  }

  const signOutBtn = container.querySelector('#btn-sign-out');
  if (signOutBtn) {
    signOutBtn.addEventListener('click', async () => {
      signOutBtn.disabled = true;
      try {
        await unregisterNativeNotifications(store);
        await store.signOut();
        ctx.showToast('Signed out.');
        renderMe(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Could not sign out.', true);
        signOutBtn.disabled = false;
      }
    });
  }

  container.querySelectorAll('[data-unblock-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await store.unblockUser(btn.getAttribute('data-unblock-id'));
        ctx.showToast('User unblocked.');
        renderMe(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Could not unblock user.', true);
        btn.disabled = false;
      }
    });
  });

  const deleteBtn = container.querySelector('#btn-delete-account');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', () => {
      ctx.showModal(`
        <h3 class="modal-title">Delete Account &amp; Data?</h3>
        <p class="section-sub">
          This permanently deletes your account, profile, posted activities, and authored stories${
            isDemo ? ' (and resets local Demo Mode storage)' : ''
          }.
        </p>
        <div class="row-between" style="margin-top:16px;">
          <button type="button" class="btn btn-outline" id="del-cancel">Cancel</button>
          <button type="button" class="btn btn-danger" id="del-confirm">Delete Permanently</button>
        </div>
      `);
      document.getElementById('del-cancel').onclick = () => ctx.closeModal();
      document.getElementById('del-confirm').onclick = async () => {
        const confirmBtn = document.getElementById('del-confirm');
        confirmBtn.disabled = true;
        try {
          await unregisterNativeNotifications(store);
          const result = await store.deleteAccount();
          ctx.closeModal();
          ctx.showToast(
            isDemo ? 'Demo account & local data deleted and reset.' : 'Your account has been permanently deleted.'
          );
          await renderMe(container, ctx);
          if (result?.appleManualRevocation || result?.googleManualRevocation) {
            ctx.showModal(`
              <h3 class="modal-title">Account deleted</h3>
              <p>Your Wanna Join? account and data have been deleted.</p>
              ${result.appleManualRevocation ? `<p>To also disconnect Apple, open your Apple Account settings, choose Sign in with Apple, select Wanna Join, and stop using it.</p><a class="btn btn-outline btn-full" href="https://account.apple.com/" target="_blank" rel="noopener">Open Apple Account</a>` : ''}
              ${result.googleManualRevocation ? `<p>To also disconnect Google, open your Google Account connections, select Wanna Join, and remove its access.</p><a class="btn btn-outline btn-full" href="https://myaccount.google.com/permissions" target="_blank" rel="noopener">Open Google Account</a>` : ''}
              <button class="btn btn-primary btn-full" id="apple-delete-done">Done</button>
            `);
            document.getElementById('apple-delete-done').onclick = () => ctx.closeModal();
          }
        } catch (err) {
          ctx.showToast(err.message || 'Could not delete account.', true);
          confirmBtn.disabled = false;
        }
      };
    });
  }
}

function bindLiveSignIn(container, ctx) {
  const signInCard = container.querySelector('#live-signin-card');
  if (signInCard) {
    const termsCheckbox = container.querySelector('#live-terms-agree');
    container.querySelectorAll('[data-oauth-provider]').forEach((button) => {
      button.addEventListener('click', async () => {
        if (!termsCheckbox.checked) {
          ctx.showToast('Confirm you are 18 or older and agree to the Terms and Privacy Policy.', true);
          return;
        }
        const buttons = container.querySelectorAll('[data-oauth-provider]');
        buttons.forEach((b) => { b.disabled = true; });
        try {
          await store.signInWithOAuth(button.getAttribute('data-oauth-provider'));
        } catch (err) {
          ctx.showToast(err.message || 'Could not start sign-in. Please try again.', true);
        } finally {
          buttons.forEach((b) => { b.disabled = false; });
        }
      });
    });
  }

}

export function renderLiveSignInCard() {
  return `
    <div id="live-signin-card" class="card signin-hero-card stack-md">
      <div class="signin-hero-head">
        <img class="signin-brand-mark" src="./icons/icon-192.png" alt="" width="56" height="56" />
        <h2 class="signin-hero-title">Welcome to Wanna Join?</h2>
        <p class="signin-hero-sub">Good company. Whatever you’re into.</p>
        <p class="signin-hero-description">Create or join activities nearby. Meet new people and make a story worth sharing.</p>
        <div class="signin-vibe-pills" role="list" aria-label="Activity ideas">
          <span class="pill pill-xs tone-teal" role="listitem">Swimming</span>
          <span class="pill pill-xs tone-gold" role="listitem">Make music</span>
          <span class="pill pill-xs tone-green" role="listitem">Paintball</span>
          <span class="pill pill-xs tone-magenta" role="listitem">Dancing</span>
          <span class="pill pill-xs tone-plum" role="listitem">Movies</span>
          <span class="pill pill-xs tone-pink" role="listitem">Help out</span>
          <span class="pill pill-xs tone-blue" role="listitem">Coffee</span>
          <span class="pill pill-xs tone-green" role="listitem">Walk</span>
          <span class="pill pill-xs tone-plum" role="listitem">Board games</span>
        </div>
      </div>
      <label class="row-wrap signin-terms-box">
        <input type="checkbox" id="live-terms-agree" />
        <span>
          I am 18 or older and agree to the <a href="./legal/terms.html" target="_blank" rel="noopener">Terms &amp; Community Guidelines</a> and <a href="./legal/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.
        </span>
      </label>
      <div class="stack-sm">
        <button type="button" class="btn btn-full oauth-button oauth-google" data-oauth-provider="google"><img src="./assets/auth/google-logo.png" alt="" width="20" height="20" />Continue with Google</button>
        <button type="button" class="btn btn-full oauth-button oauth-apple" data-oauth-provider="apple"><img src="./assets/auth/apple-logo.svg" alt="" />Continue with Apple</button>
      </div>
    </div>
  `;
}

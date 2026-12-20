import { unregisterNativeNotifications } from '../notifications.js';
import { escapeHtml } from '../constants.js';
import { store } from '../store.js';

export async function renderMe(container, ctx) {
  const user = await store.getSessionUser();
  const [profile, blockedUsers, appInfo] = await Promise.all([
    user ? store.getProfile() : Promise.resolve(null),
    user ? store.listBlockedUsers() : Promise.resolve([]),
    window.Capacitor?.isNativePlatform?.()
      ? window.Capacitor.Plugins.App.getInfo().catch(() => null)
      : Promise.resolve(null),
  ]);
  const isDemo = store.isDemoMode();

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Me</h1>
      <p class="section-sub">Your account. Your details.</p>
    </div>


    ${
      !isDemo && !user
        ? renderLiveSignInCard()
        : `
      <div class="card stack-sm">
        <h2 class="activity-title">${escapeHtml(profile?.display_name || 'You’re signed in')}</h2>
        <p class="hint compact-copy">${escapeHtml(profile?.home_city || 'Ready for your next meetup.')}</p>
        <button type="button" id="me-meetups" class="btn btn-primary btn-full">My meetups</button>
      </div>
      <details class="disclosure card">
        <summary>Edit profile <span class="hint">Optional</span></summary>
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
    `
    }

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
    ${appInfo ? `<p class="hint">Version ${escapeHtml(appInfo.version)} (build ${escapeHtml(appInfo.build)})</p>` : ''}
  `;

  const meetupsBtn = container.querySelector('#me-meetups');
  if (meetupsBtn) meetupsBtn.onclick = () => ctx.navigate('active');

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

export function renderLiveSignInCard() {
  return `
    <div id="live-signin-card" class="card stack-md">
      <div>
        <h2 class="activity-title">Welcome to Wanna Join?</h2>
        <p class="hint" style="margin:4px 0 0;">Make a plan. Meet people.</p>
      </div>
      <label class="row-wrap" style="font-size:0.84rem;">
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

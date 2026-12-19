import { escapeHtml } from '../constants.js';
import { store } from '../store.js';

export async function renderMe(container, ctx) {
  const user = await store.getSessionUser();
  const [profile, blockedUsers, providers, appInfo] = await Promise.all([
    user ? store.getProfile() : Promise.resolve(null),
    user ? store.listBlockedUsers() : Promise.resolve([]),
    !user ? store.getOAuthProviders() : Promise.resolve([]),
    window.Capacitor?.isNativePlatform?.()
      ? window.Capacitor.Plugins.App.getInfo().catch(() => null)
      : Promise.resolve(null),
  ]);
  const isDemo = store.isDemoMode();

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Me</h1>
      <p class="section-sub">Minimalist by design: just a name, a city, and moments completed.</p>
    </div>

    <div class="card-soft stack-sm">
      <strong>Simple &amp; zero-judgment</strong>
      <p class="hint" style="margin:0;color:var(--text);">
        Wanna Join? has no profile photos and no gender field. Real-world connection starts with shared curiosity, not curated appearances.
      </p>
    </div>

    ${
      !isDemo && !user
        ? renderLiveSignInCard(providers)
        : `
      <div class="stat-box">
        <div>
          <div class="label">Completed activities</div>
          <div class="hint">Verified completions</div>
        </div>
        <div class="stat-value" id="me-completed-count">${profile?.completed_count ?? 0}</div>
      </div>

      <form id="me-profile-form" class="card stack-md">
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
          <strong>Blocked Humans</strong>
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
      <strong>Legal &amp; Safety Policies</strong>
      <p class="hint" style="margin:0;">
        Read how Wanna Join? handles your minimal profile, 48-hour Safety Vault auto-deletion, and zero-tolerance community guidelines.
      </p>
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
      <div class="card stack-sm">
        <strong>Delete Account &amp; Data</strong>
        <p class="hint" style="margin:0;">
          Permanently remove your Wanna Join? profile, posted activities, and unflagged data.
        </p>
        <button type="button" id="btn-delete-account" class="btn btn-danger-outline btn-sm">
          Delete My Account
        </button>
      </div>`
        : ''
    }
    ${appInfo ? `<p class="hint">Version ${escapeHtml(appInfo.version)} (build ${escapeHtml(appInfo.build)})</p>` : ''}
  `;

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

  const signInForm = container.querySelector('#live-signin-form');
  if (signInForm) {
    const emailInput = container.querySelector('#live-email');
    const passwordInput = container.querySelector('#live-password');
    const termsCheckbox = container.querySelector('#live-terms-agree');
    const signUpBtn = container.querySelector('#btn-password-signup');

    container.querySelectorAll('[data-oauth-provider]').forEach((button) => {
      button.addEventListener('click', async () => {
        if (!termsCheckbox.checked) {
          ctx.showToast('Please agree to the Terms & Privacy Policy first.', true);
          return;
        }
        const buttons = container.querySelectorAll('[data-oauth-provider]');
        buttons.forEach((b) => { b.disabled = true; });
        try {
          await store.signInWithOAuth(button.getAttribute('data-oauth-provider'));
        } catch (err) {
          ctx.showToast(err.message || 'Could not start sign-in.', true);
        } finally {
          buttons.forEach((b) => { b.disabled = false; });
        }
      });
    });

    signInForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = signInForm.querySelector('button[type="submit"]');
      const email = (emailInput.value || '').trim();
      const password = passwordInput.value || '';
      if (!email || !password) {
        ctx.showToast('Enter both email and password.', true);
        return;
      }
      btn.disabled = true;
      try {
        await store.signInWithPassword(email, password);
        ctx.showToast('Signed in!');
        renderMe(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Invalid email or password.', true);
        btn.disabled = false;
      }
    });

    if (signUpBtn) {
      signUpBtn.addEventListener('click', async () => {
        const email = (emailInput.value || '').trim();
        const password = passwordInput.value || '';
        if (!email || password.length < 6) {
          ctx.showToast('Enter an email and a password (min 6 characters).', true);
          return;
        }
        if (termsCheckbox && !termsCheckbox.checked) {
          ctx.showToast('Please agree to the Terms & Privacy Policy first.', true);
          return;
        }
        signUpBtn.disabled = true;
        try {
          const { hasSession } = await store.signUpWithPassword(email, password);
          if (hasSession) {
            ctx.showToast('Account created & signed in!');
            renderMe(container, ctx);
          } else {
            ctx.showToast('Account created! Check your email once to confirm, then tap Sign In.');
            signUpBtn.disabled = false;
          }
        } catch (err) {
          ctx.showToast(err.message || 'Could not create account.', true);
          signUpBtn.disabled = false;
        }
      });
    }
  }

  const signOutBtn = container.querySelector('#btn-sign-out');
  if (signOutBtn) {
    signOutBtn.addEventListener('click', async () => {
      signOutBtn.disabled = true;
      try {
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
          This permanently deletes your profile, activities, and unflagged data${
            isDemo ? ' (and resets local Demo Mode storage)' : ''
          }. Flagged safety-vault evidence, if any, is retained only for safety review.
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
          await store.deleteAccount();
          ctx.closeModal();
          ctx.showToast(
            isDemo ? 'Demo account & local data deleted and reset.' : 'Your account has been permanently deleted.'
          );
          renderMe(container, ctx);
        } catch (err) {
          ctx.showToast(err.message || 'Could not delete account.', true);
          confirmBtn.disabled = false;
        }
      };
    });
  }
}

function renderLiveSignInCard(providers) {
  return `
    <form id="live-signin-form" class="card stack-md">
      <div>
        <h2 class="activity-title">Sign In or Create Account</h2>
        <p class="hint" style="margin:4px 0 0;">
          Your activities and history stay saved to your account.
        </p>
      </div>
      ${providers.length ? `
        <div class="stack-sm">
          ${providers.map((provider) => `
            <button type="button" class="btn btn-outline btn-full" data-oauth-provider="${provider}">
              Continue with ${provider === 'google' ? 'Google' : 'Apple'}
            </button>
          `).join('')}
        </div>
        <p class="hint">Or use your email and password.</p>
      ` : ''}
      <div class="field">
        <label class="label" for="live-email">Email</label>
        <input
          id="live-email"
          class="input"
          type="email"
          name="email"
          autocomplete="email"
          required
          placeholder="you@example.com"
        />
      </div>
      <div class="field">
        <label class="label" for="live-password">Password</label>
        <input
          id="live-password"
          class="input"
          type="password"
          name="password"
          autocomplete="current-password"
          minlength="6"
          required
          placeholder="Min 6 characters"
        />
      </div>
      <label class="row-wrap" style="font-size:0.84rem;">
        <input type="checkbox" id="live-terms-agree" />
        <span>
          I agree to the <a href="./legal/terms.html" target="_blank" rel="noopener">Terms &amp; Zero-Tolerance Guidelines</a> and <a href="./legal/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.
        </span>
      </label>
      <div class="stack-sm">
        <button type="submit" class="btn btn-primary btn-full">Sign In</button>
        <button type="button" id="btn-password-signup" class="btn btn-outline btn-full">Create Account</button>
      </div>
    </form>
  `;
}


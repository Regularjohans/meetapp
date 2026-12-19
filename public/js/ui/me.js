import { escapeHtml } from '../constants.js';
import { store } from '../store.js';

export async function renderMe(container, ctx) {
  const user = await store.getSessionUser();
  const [profile, blockedUsers] = await Promise.all([
    user ? store.getProfile() : Promise.resolve(null),
    user ? store.listBlockedUsers() : Promise.resolve([]),
  ]);
  const isDemo = store.isDemoMode();

  container.innerHTML = `
    <div>
      <h1 class="section-heading">Me</h1>
      <p class="section-sub">Minimalist by design: just a name, a city, and moments completed.</p>
    </div>

    <div class="card-soft stack-sm">
      <strong>Anti-vanity & zero-judgment</strong>
      <p class="hint" style="margin:0;color:var(--text);">
        Wanna Join? has no profile photos and no gender field. Real-world connection starts with shared curiosity, not curated appearances.
      </p>
    </div>

    ${
      !isDemo && !user
        ? renderLiveSignInCard()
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
    const otpWrap = container.querySelector('#live-otp-wrap');
    const otpInput = container.querySelector('#live-otp-code');
    const verifyOtpBtn = container.querySelector('#btn-verify-otp');
    let lastEmail = '';

    signInForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = signInForm.querySelector('button[type="submit"]');
      btn.disabled = true;
      lastEmail = signInForm.email.value.trim();
      try {
        await store.sendMagicLink(lastEmail);
        ctx.showToast('Magic link / code sent! Check your email inbox.');
        otpWrap.classList.remove('hidden');
      } catch (err) {
        ctx.showToast(err.message || 'Could not send magic link.', true);
      } finally {
        btn.disabled = false;
      }
    });

    verifyOtpBtn.addEventListener('click', async () => {
      const code = (otpInput.value || '').trim();
      if (!code) {
        ctx.showToast('Enter the 6-digit code from your email.', true);
        return;
      }
      verifyOtpBtn.disabled = true;
      try {
        await store.verifyEmailOtp(lastEmail || signInForm.email.value, code);
        ctx.showToast('Signed in!');
        renderMe(container, ctx);
      } catch (err) {
        ctx.showToast(err.message || 'Invalid or expired code.', true);
        verifyOtpBtn.disabled = false;
      }
    });

    const passwordInput = container.querySelector('#live-password');
    const passwordBtn = container.querySelector('#btn-password-signin');
    const termsCheckbox = container.querySelector('#live-terms-agree');
    if (passwordBtn) {
      passwordBtn.addEventListener('click', async () => {
        const email = (signInForm.email.value || '').trim();
        const password = passwordInput?.value || '';
        if (!email || !password) {
          ctx.showToast('Enter both email and password.', true);
          return;
        }
        if (termsCheckbox && !termsCheckbox.checked) {
          ctx.showToast('Please agree to the Terms & Privacy Policy first.', true);
          return;
        }
        passwordBtn.disabled = true;
        try {
          await store.signInWithPassword(email, password);
          ctx.showToast('Signed in!');
          renderMe(container, ctx);
        } catch (err) {
          ctx.showToast(err.message || 'Invalid email or password.', true);
          passwordBtn.disabled = false;
        }
      });
    }
  }

  const signOutBtn = container.querySelector('#btn-sign-out');
  if (signOutBtn) {
    signOutBtn.addEventListener('click', async () => {
      await store.signOut();
      ctx.showToast('Signed out.');
      renderMe(container, ctx);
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

function renderLiveSignInCard() {
  return `
    <form id="live-signin-form" class="card stack-md">
      <div>
        <h2 class="activity-title">Sign in with Email</h2>
        <p class="hint" style="margin:4px 0 0;">
          Tap the email link to jump straight back into Wanna Join?, or type the 6-digit code below.
        </p>
      </div>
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
      <label class="row-wrap" style="font-size:0.84rem;">
        <input type="checkbox" id="live-terms-agree" required />
        <span>
          I agree to the <a href="./legal/terms.html" target="_blank" rel="noopener">Terms &amp; Zero-Tolerance Guidelines</a> and <a href="./legal/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.
        </span>
      </label>
      <button type="submit" class="btn btn-primary btn-full">Send Sign-In Link or Code</button>

      <div id="live-otp-wrap" class="hidden stack-sm" style="padding-top:10px;border-top:1px solid var(--border);">
        <label class="label" for="live-otp-code">Or enter 6-digit email code</label>
        <div class="row-between">
          <input
            id="live-otp-code"
            class="input"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="8"
            placeholder="123456"
          />
          <button type="button" id="btn-verify-otp" class="btn btn-secondary btn-sm">Verify</button>
        </div>
      </div>

      <details class="stack-sm" style="padding-top:10px;border-top:1px solid var(--border);">
        <summary class="hint" style="cursor:pointer;font-weight:600;">Sign in with password instead</summary>
        <div class="field" style="margin-top:8px;">
          <label class="label" for="live-password">Password</label>
          <input
            id="live-password"
            class="input"
            type="password"
            autocomplete="current-password"
            placeholder="Enter password"
          />
        </div>
        <button type="button" id="btn-password-signin" class="btn btn-secondary btn-full">Sign In with Password</button>
      </details>
    </form>
  `;
}


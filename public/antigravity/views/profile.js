import { escapeHtml } from '../../js/constants.js';
import { getCategoryTone, searchCategories } from '../../js/categories.js';
import { renderAvatar, shareApp, SHARE_ICON } from '../../js/ui/activity-actions.js';

export async function renderProfile(container, ctx) {
  const api = ctx.api;
  const user = await api.getSessionUser().catch(() => null);

  if (!user) {
    container.innerHTML = `
      <div class="ag-surface-card stack-md" style="padding:24px 18px;text-align:center;">
        <img src="../icons/icon-192.png" alt="" width="56" height="56" style="border-radius:14px;margin:0 auto;box-shadow:0 4px 14px rgba(30,86,56,0.2);" />
        <div class="stack-xs">
          <h1 class="ag-h1">Other apps provide the activity.<br />Wanna Join? provides the company.</h1>
          <p class="ag-sub">Tag a gym, café, library, or event — and find people to go with.</p>
        </div>

        <label style="display:flex;align-items:flex-start;gap:8px;text-align:left;font-size:0.78rem;color:var(--text-muted);cursor:pointer;">
          <input type="checkbox" id="ag-consent" style="margin-top:2px;width:18px;height:18px;" />
          <span>I am 18 or older and agree to the <a href="../legal/terms.html" target="_blank" rel="noopener" style="color:var(--primary);">Terms</a> and <a href="../legal/privacy.html" target="_blank" rel="noopener" style="color:var(--primary);">Privacy Policy</a>.</span>
        </label>

        <div class="stack-sm">
          <button type="button" class="ag-oauth-btn" data-oauth="google">
            <img src="../assets/auth/google-logo.png" alt="" width="20" height="20" />
            <span>Continue with Google</span>
          </button>
          <button type="button" class="ag-oauth-btn ag-oauth-apple" data-oauth="apple">
            <img src="../assets/auth/apple-logo.svg" alt="" />
            <span>Continue with Apple</span>
          </button>
        </div>

        <div style="border-top:1px solid var(--border);padding-top:14px;" class="stack-sm">
          <button type="button" class="btn btn-soft btn-full" id="ag-try-preview">Try Interactive Oslo Preview</button>
          <p class="hint">Explore every screen with sample Oslo plans — no sign-in required.</p>
        </div>
      </div>

      <a class="ag-version-card" href="../">
        <span>← Open Johan’s saved v162</span>
        <span>Switch</span>
      </a>
    `;
    const consent = container.querySelector('#ag-consent');
    container.querySelectorAll('[data-oauth]').forEach(btn => {
      btn.onclick = async () => {
        if (!consent.checked) { ctx.showToast('Please confirm you are 18+ and agree to the Terms.', true); return; }
        try { await ctx.api.signInWithOAuth(btn.dataset.oauth); }
        catch (err) { ctx.showToast(err.message || 'Sign-in failed.', true); }
      };
    });
    container.querySelector('#ag-try-preview').onclick = () => ctx.enterPreviewMode();
    return;
  }

  const [profile, activities, moments, blocked, prefs] = await Promise.all([
    api.getProfile().catch(() => null),
    api.listActivities().catch(() => []),
    api.listPublicMoments().catch(() => []),
    api.listBlockedUsers().catch(() => []),
    api.getNotificationPreferences().catch(() => null),
  ]);
  const uid = user.id || profile?.id;
  const hosted = activities.filter(a => a.creator_id === uid).length;
  const joined = activities.filter(a => a.creator_id !== uid && a.my_participation && !['left', 'walked_away'].includes(a.my_participation.status)).length;
  const posts = moments.filter(m => m.author_id === uid && m.is_published).length;

  container.innerHTML = `
    <div class="ag-surface-card stack-md">
      <div style="display:flex;align-items:center;gap:12px;">
        ${renderAvatar(profile?.display_name || 'You', 'lg')}
        <div class="stack-xs" style="min-width:0;">
          <h1 class="ag-h1" style="font-size:1.25rem;">${escapeHtml(profile?.display_name || 'Member')}</h1>
          <p class="hint">${escapeHtml(profile?.home_city || 'Oslo')} · Verified sign-in</p>
        </div>
      </div>
      <div class="ag-stats-grid">
        <div class="ag-stat"><strong>${hosted}</strong><span>Hosted</span></div>
        <div class="ag-stat"><strong>${joined}</strong><span>Joined</span></div>
        <div class="ag-stat"><strong>${posts}</strong><span>Posts</span></div>
      </div>
      <div class="row-wrap">
        <button type="button" class="btn btn-primary btn-sm" id="ag-pr-meetups">My meetups</button>
        <button type="button" class="btn btn-outline btn-sm" id="ag-pr-share">${SHARE_ICON} Share app</button>
      </div>
    </div>

    <a class="ag-version-card" href="../">
      <span>Best of Both · Open saved v162</span>
      <span>Switch →</span>
    </a>

    <details class="ag-surface-card ag-disclosure">
      <summary><span>Edit profile</span><span class="ag-preview-pill">${escapeHtml(profile?.display_name || '')}</span></summary>
      <form id="ag-pr-form" class="stack-sm">
        <div class="field"><label class="label" for="ag-pr-name">Display name</label><input id="ag-pr-name" class="input" maxlength="40" required value="${escapeHtml(profile?.display_name || '')}" /></div>
        <div class="field"><label class="label" for="ag-pr-city">Home city</label><input id="ag-pr-city" class="input" maxlength="50" required value="${escapeHtml(profile?.home_city || '')}" /></div>
        <button type="submit" class="btn btn-primary btn-sm">Save profile</button>
      </form>
    </details>

    <button type="button" class="ag-surface-card" id="ag-pr-area" style="display:flex;align-items:center;justify-content:space-between;width:100%;font-weight:750;font-size:0.95rem;cursor:pointer;text-align:left;">
      <span>Area &amp; GPS distance</span>
      <span class="ag-preview-pill">Adjust ›</span>
    </button>

    ${prefs ? `<details class="ag-surface-card ag-disclosure">
      <summary><span>Notifications</span><span class="ag-preview-pill">${prefs.enabled ? 'On' : 'Off'}</span></summary>
      <form id="ag-pr-notif" class="stack-sm">
        <label class="ag-toggle-row"><span>All notifications</span><span class="ag-switch"><input id="ag-n-all" type="checkbox"${prefs.enabled ? ' checked' : ''} /><span></span></span></label>
        <label class="ag-toggle-row"><span>New activities</span><span class="ag-switch"><input id="ag-n-act" type="checkbox"${prefs.new_activities ? ' checked' : ''} /><span></span></span></label>
        <div class="field">
          <label class="label" for="ag-n-cat-q">Activity alert categories <span class="hint">(empty = all)</span></label>
          <div class="row-wrap" id="ag-n-cat-sel"></div>
          <input id="ag-n-cat-q" class="input" type="search" placeholder="Filter alerts by category…" />
          <div class="row-wrap" id="ag-n-cat-res"></div>
        </div>
        <label class="ag-toggle-row"><span>New posts</span><span class="ag-switch"><input id="ag-n-post" type="checkbox"${prefs.new_posts ? ' checked' : ''} /><span></span></span></label>
        <button type="submit" class="btn btn-primary btn-sm">Save preferences</button>
      </form>
    </details>` : ''}

    <details class="ag-surface-card ag-disclosure">
      <summary><span>Blocked users</span><span class="ag-preview-pill">${blocked.length}</span></summary>
      ${blocked.length ? blocked.map(b => `<div class="row-between" style="padding:6px 0;"><span class="compact-copy">${escapeHtml(b.display_name || 'Member')}</span><button type="button" class="btn btn-outline btn-xs" data-unblock="${escapeHtml(b.blocked_id || b.id)}">Unblock</button></div>`).join('') : '<p class="hint">No blocked users.</p>'}
    </details>

    <details class="ag-surface-card ag-disclosure">
      <summary><span>Support &amp; legal</span><span class="ag-preview-pill">Info</span></summary>
      <div class="stack-sm">
        <p class="hint">Customer support: wannajoinsupport@gmail.com</p>
        <div class="row-wrap">
          <a href="../legal/privacy.html" target="_blank" rel="noopener" class="btn btn-outline btn-xs">Privacy Policy</a>
          <a href="../legal/terms.html" target="_blank" rel="noopener" class="btn btn-outline btn-xs">Terms</a>
          <a href="../legal/child-safety.html" target="_blank" rel="noopener" class="btn btn-outline btn-xs">Child Safety</a>
        </div>
      </div>
    </details>

    ${ctx.isPreviewMode
      ? `<button type="button" class="btn btn-outline btn-full" id="ag-pr-exit-preview">Exit Preview mode</button>`
      : `<div class="stack-sm">
          <button type="button" class="btn btn-outline btn-full" id="ag-pr-signout">Sign out</button>
          <button type="button" class="btn btn-danger-outline btn-full" id="ag-pr-delete">Delete account</button>
        </div>`
    }
  `;

  container.querySelector('#ag-pr-meetups').onclick = () => ctx.navigate('meetups');
  container.querySelector('#ag-pr-share').onclick = () => shareApp(ctx);
  container.querySelector('#ag-pr-area').onclick = () => ctx.openAreaSheet(() => renderProfile(container, ctx));
  container.querySelector('#ag-pr-form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api.updateProfile({
        display_name: container.querySelector('#ag-pr-name').value.trim(),
        home_city: container.querySelector('#ag-pr-city').value.trim(),
      });
      ctx.showToast('Profile saved.');
      ctx.refreshHeader();
      renderProfile(container, ctx);
    } catch (err) { ctx.showToast(err.message || 'Could not save profile.', true); }
  };
  const notifCats = new Set(Array.isArray(prefs?.activity_categories) ? prefs.activity_categories : []);
  const paintNotifCats = (q = '') => {
    const selEl = container.querySelector('#ag-n-cat-sel');
    const resEl = container.querySelector('#ag-n-cat-res');
    if (!selEl || !resEl) return;
    selEl.innerHTML = [...notifCats].map(c => `<button type="button" class="pill pill-xs pill-btn tone-${getCategoryTone(c)}" data-nrm="${escapeHtml(c)}">${escapeHtml(c)} ×</button>`).join('');
    selEl.querySelectorAll('[data-nrm]').forEach(btn => {
      btn.onclick = () => { notifCats.delete(btn.dataset.nrm); paintNotifCats(container.querySelector('#ag-n-cat-q')?.value || ''); };
    });
    const hits = searchCategories(q).filter(c => !notifCats.has(c)).slice(0, q ? 10 : 6);
    resEl.innerHTML = hits.map(c => `<button type="button" class="pill pill-xs pill-btn tone-${getCategoryTone(c)}" data-nadd="${escapeHtml(c)}">+ ${escapeHtml(c)}</button>`).join('');
    resEl.querySelectorAll('[data-nadd]').forEach(btn => {
      btn.onclick = () => { notifCats.add(btn.dataset.nadd); paintNotifCats(container.querySelector('#ag-n-cat-q')?.value || ''); };
    });
  };
  paintNotifCats();
  container.querySelector('#ag-n-cat-q')?.addEventListener('input', (e) => paintNotifCats(e.target.value));
  container.querySelector('#ag-pr-notif')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.setNotificationPreferences({
        ...prefs,
        enabled: container.querySelector('#ag-n-all').checked,
        new_activities: container.querySelector('#ag-n-act').checked,
        new_posts: container.querySelector('#ag-n-post').checked,
        activity_categories: [...notifCats],
      });
      ctx.showToast('Preferences saved.');
    } catch (err) { ctx.showToast(err.message || 'Could not save.', true); }
  });
  container.querySelectorAll('[data-unblock]').forEach(btn => {
    btn.onclick = async () => {
      try { await api.unblockUser(btn.dataset.unblock); ctx.showToast('User unblocked.'); renderProfile(container, ctx); }
      catch (err) { ctx.showToast(err.message || 'Could not unblock.', true); }
    };
  });
  container.querySelector('#ag-pr-exit-preview')?.addEventListener('click', () => ctx.exitPreviewMode());
  container.querySelector('#ag-pr-signout')?.addEventListener('click', async () => {
    await api.signOut();
    ctx.showToast('Signed out.');
    ctx.refreshHeader();
    renderProfile(container, ctx);
  });
  container.querySelector('#ag-pr-delete')?.addEventListener('click', () => {
    const bodyEl = ctx.openSheet('Delete account?', `
      <p class="hint">This permanently removes your Wanna Join? account, activities, posts, and comments. Your Google or Apple account is not affected.</p>
      <div class="row-between">
        <button type="button" class="btn btn-outline btn-sm" id="ag-da-cancel">Cancel</button>
        <button type="button" class="btn btn-danger btn-sm" id="ag-da-confirm">Delete permanently</button>
      </div>
    `);
    bodyEl.querySelector('#ag-da-cancel').onclick = () => ctx.closeSheet();
    bodyEl.querySelector('#ag-da-confirm').onclick = async (e) => {
      e.currentTarget.disabled = true;
      try {
        await api.deleteAccount();
        ctx.closeSheet();
        ctx.showToast('Account deleted.');
        ctx.refreshHeader();
        renderProfile(container, ctx);
      } catch (err) { ctx.showToast(err.message || 'Could not delete account.', true); e.currentTarget.disabled = false; }
    };
  });
}


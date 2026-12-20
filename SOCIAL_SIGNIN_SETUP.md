# Google and Apple sign-in — build 7

The app now offers only **Continue with Google** and **Continue with Apple**. The same button creates an account on first use and signs in on later use. There are no app passwords, magic links, email codes, or app confirmation emails. Google and Apple may still require their normal account authentication. The existing 18+ / Terms agreement remains. The button logos are official provider artwork; the bundled Google button font is a 4.2 KB subset.

## Release status

Implementation passes 53 automated tests. Both live providers are configured. Android build run `50534919230` produced 1.0.6 / 7; iOS upload run `50540464422` produced 1.0 / 7. Both contain only Google/Apple sign-in UI and the correct live backend. Build 7 is available to both internal test groups: iOS 1.0 (7), Android 1.0.6 (7). TestFlight reports Julie's iPhone 13 mini on iOS 26.5 has installed 1.0 (7). The owner reported successful Google sign-in and posting on Android, and Julie reported successful Apple sign-in, seeing that post, and joining it on iPhone on 20 December 2026. Further lifecycle and account-deletion checks remain required before public submission.

## Provider configuration

- Supabase project: `looquulhfwjwferfefbp`.
- Google Cloud project: **Wanna Join**, `upheld-booking-518220-h3`. Google API Services User Data Policy accepted with the owner's explicit approval. Branding and policy links saved. Audience is External / In production, so ordinary Google accounts can sign in. Only basic identity, email and name are requested.
- Google OAuth client: **Wanna Join Supabase**, Web application client `1043045235060-ufa9iu91vjel8e5or1722jfvjecbnq92.apps.googleusercontent.com`, created for the browser-based OAuth flow. Authorized redirect URI: `https://looquulhfwjwferfefbp.supabase.co/auth/v1/callback`. Its client ID and client secret are saved in the enabled Supabase Google provider. Nonce validation remains enabled; email-less users are not allowed.
- Apple team: `25WN6K2H3T`; primary App ID: `app.wannajoin.mobile`. Sign in with Apple capability is enabled.
- Apple Services ID: `app.wannajoin.signin`, associated with the primary App ID. Domain: `looquulhfwjwferfefbp.supabase.co`; return URL is the Supabase callback above.
- Dedicated Sign in with Apple key `JXSRZHF5Z7` is registered and downloaded privately, outside version control (mode 0600). The Services ID and ES256 client secret are saved in the enabled Supabase Apple provider. **Rotate the client secret before 17 June 2027, 21:07 UTC**, updating the provider and Edge secret together. The private key and provider secrets are never shipped in the app.
- Edge Function secrets `APPLE_CLIENT_ID=app.wannajoin.signin` and `APPLE_CLIENT_SECRET` are saved in the live project; the secret matches the provider. Update both on rotation.
- The Site URL is now `https://regularjohans.github.io/wannajoin/`. Verified redirect allowlist includes: `app.meetapp.mobile://auth-callback`, `app.wannajoin.mobile://auth-callback`, and the canonical web URL `https://regularjohans.github.io/wannajoin/`.
- Disable the Supabase Email provider only after the replacement builds and store review access are ready. Do not disable the global user-signups switch; social users must still be able to create accounts.

## Account deletion

The authenticated `save-apple-signin` Edge Function validates an Apple refresh token with Apple, verifies the returned identity token using Apple's public keys and matches the subject to the authenticated user's Apple identity. It stores the token in `apple_signin_tokens`, which has RLS enabled and no anonymous/authenticated privileges. Only the server service role can access it. Account deletion revokes this token, signs out all Supabase sessions, then deletes the account and cascaded records. Missing legacy tokens do not prevent deletion; the app provides Apple's documented manual disconnection instructions after successful deletion. Never place tokens or provider secrets in logs, public metadata or source control.

Deploy `save-apple-signin` and `delete-account` together with `_shared/apple-auth.js`; keep JWT verification enabled. The database migration is `20261219201115_apple_signin_revocation.sql`; it is applied to the live project. Both functions are deployed. Anonymous calls return 401, and the token table denies reads and writes by both anonymous and signed-in app users.

## Verification before distribution

1. Verify Google and Apple authorization endpoints both reach the actual provider (no disabled-provider, redirect mismatch or invalid-client errors).
2. On both platforms: first sign-in, sign-out/sign-in, browser cancellation, app return while running, and app return from cold launch.
3. Verify provider failures show a recoverable message and the buttons can be retried; no email/password UI appears.
4. Verify Apple private email users can edit a sensible display name; never use the private relay address as a public name.
5. Verify Apple revocation tokens are inaccessible to both anonymous and ordinary signed-in database clients.
6. Test deletion using a disposable Apple app account and a disposable Google app account. Deleting the Wanna Join account must not delete the person's Google/Apple account.
7. Update Apple/Google private review instructions: the former email/password review credentials no longer apply to build 7. Resolve any store-specific review access requirements before resubmitting. Record the actual new iPhone build, not build 6.

The app uses the existing Capacitor system-browser plugin and PKCE callbacks, with no extra mobile authentication SDK. Google/Apple passwords are entered only with the provider. The in-app WebView never navigates to provider login pages.

## Live activation checks — 19 December 2026

- Public auth settings report both Google and Apple enabled.
- Both authorization routes return 302 to their correct providers. Actual Google account chooser and Apple sign-in screen load without redirect/client errors.
- Both provider token endpoints return `invalid_grant` (not `invalid_client`) for a deliberately invalid refresh token, checking credential recognition without using or changing a user session. This does not replace a full real-account login.
- Private Apple token table and JWT-protected Edge Functions retain their previous access checks.
- Both repository main branches now include `b8f7293`; canonical GitHub Pages deployment succeeded (run `50540442628`).
- iOS build 7 upload succeeded in run `50540464422`; build `6e2d693b-78f9-4821-9321-cd02b9f3444d` is Testing in Internal Testers (2 testers), with updated What to Test saved. Android 7 (1.0.6) is Active / Available for internal testers, release 2 in track `4700027638385299020`. Google Play reports a 3.45 MB install; the only validation warning is the optional missing deobfuscation map (R8 is not enabled).
- Full Google web login verified on 19 December 2026 using the owner's approved account: profile loaded, the session survived a page reload, Sign Out returned to the social-login form, and a second Google login succeeded. The existing profile was retained. The first attempt expired while waiting for phone approval (`OAuth state has expired` in the auth logs); a fresh attempt succeeded without configuration or code changes. No app password or confirmation email was required.
- Device update — 20 December 2026 (user-reported): Google sign-in and posting work on Android; Julie signed in with Apple on iPhone, saw the Android activity, and joined it. This verifies those two native sign-in paths for these testers. Physical meetup confirmation/completion, cancellation/cold-launch variants, and disposable-account deletion remain unverified.
- Public store submission remains on hold for the physical iPhone recording and a dedicated Google reviewer account. Old app email/password reviewer credentials do not work in build 7. Apple and Google require usable social-login account details for review; do not expose the owner's personal account.

Review-access requirements: [Apple](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/) and [Google Play](https://support.google.com/googleplay/android-developer/answer/15748846). A dedicated Google reviewer account must be supplied and tested before the public submission; the existing build-6 email provider remains temporarily available for its already-pending review, while build 7 has no email-login interface. Disable Email when that older review is superseded.

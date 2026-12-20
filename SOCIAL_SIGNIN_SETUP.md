# Google and Apple sign-in — build 10 delivered to testers

The app now offers only **Continue with Google** and **Continue with Apple**. The same button creates an account on first use and signs in on later use. There are no app passwords, magic links, email codes, or app confirmation emails. Google and Apple may still require their normal account authentication. The existing 18+ / Terms agreement remains. The button logos are official provider artwork; the bundled Google button font is a 4.2 KB subset.

## Release status — 20 December 2026

The delivered internal-test build 10 releases are Android **1.0.9 (10)** (`app.meetapp.mobile`) and iOS **1.0 (10)** (`app.wannajoin.mobile`, App Store Connect app `6849314407`). Both providers are configured. The candidate includes Activities / Posts / Meetups navigation, profile at the top, public activity comments, likes, editable activities, optional visible meetup pins and activity notifications. It keeps the same Google/Apple login flow.

Android 1.0.9 (10) is available to Google Play internal testers as release 5, verified at 17:06. iOS 1.0 (10) is `VALID` / `IN_BETA_TESTING`; App Store version 1.0 selects build 10 in its `PREPARE_FOR_SUBMISSION`, `MANUAL` draft. Play closed Alpha 1.0.9 (10) is saved for full rollout, replacing the build 9 draft. Publishing overview has six changes not submitted for review; build 6 remains the active closed release until review. Automated pre-review checks have started but do not submit the package. Both exported artifacts passed source checks, including the iOS app privacy manifest, and canonical web v17 is live at `0daf3fc`. No new public review has been submitted. The physical-iPhone recording and tested reviewer access remain outstanding. These states do not establish public release. See `STORE_LAUNCH_GUIDE.md` for current track links and shipping actions.

The owner reported successful Google sign-in and posting on Android build 7; Julie reported successful Apple sign-in, seeing that post and joining on iPhone build 7 on 20 December. That is completed testing evidence for those flows. It does not establish build 10 physical-device testing, meetup completion, disposable-account deletion, cancellation/cold-launch variants or background notification delivery.

A tested dedicated Google reviewer account is still needed. The Antigravity CLI inquiry failed before reaching its agent, so it did not verify a Google account; its old app email/password handoff is unsuitable. The old app email/password credentials do not work in the current social-login interface. Apple’s physical-iPhone recording request remains outstanding. No replacement recording has been supplied in the local handoff.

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

Google sign-in requests basic identity only and does not request offline access. Supabase returns an initial provider access token but does not refresh or manage Google tokens. The app uses no Google data API and adds no separate Google-token storage. On deletion, an already available Google session token is sent to the authenticated deletion function. The server calls Google tokeninfo and checks the Google subject against the authenticated user’s linked identity and the audience against the configured OAuth client before revoking it. Missing or expired tokens still allow app-account deletion and show a Google Account connections link for manual disconnection. Another user’s or another OAuth client’s token is never revoked. See [Supabase provider-token behavior](https://supabase.com/docs/guides/auth/social-sign-in), [Google’s deletion/revocation guidance](https://developers.google.com/identity/siwg/best-practices) and [Google’s own POST/header tokeninfo implementation](https://github.com/googleapis/google-auth-library-nodejs/blob/main/src/auth/oauth2client.ts).


The authenticated `save-apple-signin` Edge Function validates an Apple refresh token with Apple, verifies the returned identity token using Apple's public keys and matches the subject to the authenticated user's Apple identity. It stores the token in `apple_signin_tokens`, which has RLS enabled and no anonymous/authenticated privileges. Only the server service role can access it. Account deletion revokes this token, signs out all Supabase sessions, then deletes the account and cascaded records. Missing legacy tokens do not prevent deletion; the app provides Apple's documented manual disconnection instructions after successful deletion. Never place tokens or provider secrets in logs, public metadata or source control.

Deploy `save-apple-signin` and `delete-account` with `_shared/apple-auth.js` and `_shared/google-auth.js`; keep JWT verification enabled. The updated deletion function is deployed as version 7 with JWT verification enabled for the build 10 candidate. The database migration is `20261219201115_apple_signin_revocation.sql`; it is applied to the live project. `save-apple-signin` remains deployed, and `delete-account` now includes Google token verification/revocation. Anonymous calls return 401, and the token table denies reads and writes by both anonymous and signed-in app users.

## Current review access and remaining verification

Provide a tested dedicated Google account in the private review/app-access fields for both stores; do not supply the owner's personal account or put credentials in public metadata. Reviewers use **Profile → Continue with Google**. Apple sign-in is also available. There is no separate app profile-registration form or app email/password login. The existing age/Terms agreement still applies.

Update private review instructions to the final candidate's **Activities**, **Posts** and **Meetups** tabs, profile at the top, **+ Create activity**, shared comments and host **Edit activity**. The full walkthrough, including likes, optional meetup pins, notifications and deletion, is in `STORE_LAUNCH_GUIDE.md`.

The outstanding physical-device evidence covers meetup confirmation/completion, disposable Apple/Google app-account deletion and background alerts. Cancellation and cold-launch OAuth-return variants were not established by the successful build 7 login reports. Existing automated provider/permission tests passed, but should not be described as those unperformed phone tests. The requested recording must show the final candidate on a physical iPhone, including actual permanent deletion of a disposable account, the successful signed-out result and any provider-disconnection instructions. Verify its own content disappears from the other phone. Showing only the confirmation dialog does not complete this check.

The app’s purpose is: “Post activities you’re about to start, so people nearby can join if they want to.” It is for adults 18+ seeking spontaneous activities nearby.

The app uses the Capacitor system browser and PKCE callbacks. Provider passwords are entered only on Google/Apple pages. The in-app WebView does not host provider login pages. Deleting the Wanna Join account does not delete the person's Google or Apple account.

## Historical activation evidence — builds 7, 19–20 December 2026

- Public auth settings reported both Google and Apple enabled.
- Both authorization routes returned 302 to their correct providers. The Google account chooser and Apple sign-in screen loaded without redirect/client errors.
- Both provider token endpoints returned `invalid_grant` (not `invalid_client`) for a deliberately invalid refresh token, checking credential recognition without using or changing a user session. This does not replace a full real-account login.
- The private Apple token table and JWT-protected Edge Functions passed their access checks.
- Both repository main branches included `b8f7293`; canonical GitHub Pages deployment succeeded (run `50540442628`).
- iOS build 7 upload succeeded in run `50540464422`; build `6e2d693b-78f9-4821-9321-cd02b9f3444d` was Testing in Internal Testers (2 testers), with updated What to Test saved. Android 7 (1.0.6) was Active / Available for internal testers, release 2 in track `4700027638385299020`. Google Play reported a 3.45 MB install; the only validation warning was the optional missing deobfuscation map (R8 is not enabled).
- Full Google web login verified on 19 December 2026 using the owner's approved account: profile loaded, the session survived a page reload, Sign Out returned to the social-login form, and a second Google login succeeded. The existing profile was retained. The first attempt expired while waiting for phone approval (`OAuth state has expired` in the auth logs); a fresh attempt succeeded without configuration or code changes. No app password or confirmation email was required.
- Device update — 20 December 2026 (user-reported): Google sign-in and posting work on Android; Julie signed in with Apple on iPhone, saw the Android activity, and joined it. This verifies those two native sign-in paths for these testers. Physical meetup confirmation/completion, cancellation/cold-launch variants, and disposable-account deletion remain unverified.
- The build 7 handoff had not resubmitted the public store version: a dedicated Google reviewer account and the requested physical-iPhone recording were outstanding. The current build 10 test-delivery status is recorded above; historical email/password review credentials remain unsuitable.

Review-access references: [Apple](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/) and [Google Play](https://support.google.com/googleplay/android-developer/answer/15748846). The email provider was left enabled for older build 6 review access; that historical compatibility setting does not add an email-login interface to the current social-login interface. Revisit it only after older review access is superseded and replacement social review access is working.

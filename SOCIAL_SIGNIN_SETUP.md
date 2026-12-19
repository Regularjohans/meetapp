# Google and Apple sign-in — build 7

The app now offers only **Continue with Google** and **Continue with Apple**. The same button creates an account on first use and signs in on later use. There are no app passwords, magic links, email codes, or app confirmation emails. Google and Apple may still require their normal account authentication. The existing 18+ / Terms agreement remains. The button logos are official provider artwork; the bundled Google button font is a 4.2 KB subset.

## Release status

Implementation passes 53 automated tests. Final signed Android and iOS builds passed; they remain undistributed while provider activation is pending. Source commit: `644d6fa`. Android run: `50534919230` (1.0.6 / 7); iOS run: `50534922020` (1.0 / 7, upload disabled). Packaged assets were inspected: both contain only Google/Apple sign-in UI and the correct live backend. Do not distribute build 7 or record the Apple review video until both live providers and both native callbacks have been verified. Build 6 remains the currently distributed email/password release.

## Provider configuration

- Supabase project: `looquulhfwjwferfefbp`.
- Google Cloud project: **Wanna Join**, `upheld-booking-518220-h3`. A dedicated project has been created; Google Auth branding is prepared and awaiting acceptance of Google's User Data Policy. Request only basic identity, email and name scopes.
- Google OAuth client: create a Web application client for the browser-based OAuth flow. Authorized redirect URI: `https://looquulhfwjwferfefbp.supabase.co/auth/v1/callback`. Store its client ID and client secret in the Supabase Google provider. Keep nonce validation enabled. Google audience must allow the intended testers and, before general release, all app users.
- Apple team: `25WN6K2H3T`; primary App ID: `app.wannajoin.mobile`. Sign in with Apple capability is enabled.
- Apple Services ID: `app.wannajoin.signin`, associated with the primary App ID. Domain: `looquulhfwjwferfefbp.supabase.co`; return URL is the Supabase callback above.
- A dedicated Sign in with Apple key is prepared for registration. Store the downloaded `.p8` securely outside version control. Generate an Apple client secret with an established JWT library, never ship it in the client. Set the Services ID and generated secret in Supabase's Apple provider. The web OAuth secret must be renewed before its expiration (Apple allows at most six months).
- Edge Function secrets: `APPLE_CLIENT_ID=app.wannajoin.signin` and `APPLE_CLIENT_SECRET` matching the provider's current secret. Update both on rotation.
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

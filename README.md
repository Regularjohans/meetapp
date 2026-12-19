# Wanna Join?

Lightweight activities and meetups. The canonical working folder is `/home/johan/meetapp`.

- Continue with Google or Apple; display name and city. No email/password or email-code authentication UI.
- Browse, post and join activities or arrange a phone call.
- Both participants tap **We've met**. In-person confirmation sends a single fresh location to the server; a pair must be within 200 metres, with both taps within 10 minutes and location accuracy at most 100 metres. This is not proof of identity or safety.
- Exact check-in coordinates are private, removed on ending/completing the meetup, or by a five-minute cleanup job after ten minutes. No background tracking.
- Phone calls use **We're on the call**, without location.
- Report, block and end meetup remain available. Ending is an atomic server operation.
- Optional text stories (up to 1,000 characters) publish only after every included, confirmed participant approves. No photo capture, upload or display.
- In-app account deletion removes the Auth account and associated app records. Support and web deletion requests: regularjohans@gmail.com.

## Run and verify

```bash
npm ci
npm test
python3 -m http.server 8081 --directory public
```

`public/config.js` selects the live Supabase project. Empty URL/key values enable a local demo with simulated location, partner confirmation and consent. Never ship demo configuration as the live app.

`tests/handshake.sql` is a transactional integration test for the deployed database: fixtures are rolled back. It checks distance, accuracy, freshness, permissions, mutual consent, phone calls, blocking, ending, expiry and completion counts.

## Backend

`supabase/schema.sql` is the baseline only; apply migrations in chronological order for the current app. Do not rerun the baseline over an existing deployment. Existing project `looquulhfwjwferfefbp` has the photo-free migrations applied. The old photo cleanup job is disabled and photo upload policies are removed; legacy columns/functions remain solely for compatibility and deletion of any legacy records.

For a fresh project, apply the baseline, then migrations using the Supabase CLI. The first, historical photo-scheduler migration requires the project URL and public anon JWT in Vault; the later migration disables that scheduler. The active location cleanup uses database cron directly, with no external credentials. Deploy `delete-account` as a JWT-verified Edge Function. Auth provider secrets belong in Supabase, never in the app. The app presents Google and Apple only. Both live providers are configured for build 7; see `SOCIAL_SIGNIN_SETUP.md` for release verification and the Apple secret rotation date. Deploy `save-apple-signin` and the updated `delete-account` function with JWT verification enabled.

## Native releases

```bash
npm run cap:sync
npm run cap:android
npm run cap:ios
```

Android retains the existing application ID `app.meetapp.mobile`. iOS retains `app.wannajoin.mobile`. Build 6 removes camera/photo permissions; build 7 replaces email/password with Google/Apple sign-in. GitHub Actions in `Regularjohans/meetapp` contain the signing configuration; both release jobs run the unit tests before building.

See `STORE_LAUNCH_GUIDE.md` for release copy, privacy declarations, review steps and remaining submission requirements.

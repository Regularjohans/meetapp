# Wanna Join? — App Store & Google Play Store Launch Guide (Mobile-Only)

Wanna Join? is built as a lightweight native mobile app (`appId: app.wannajoin.mobile`, `appName: Wanna Join?`) for **iOS** and **Android** using **Capacitor** + **Supabase** (`https://looquulhfwjwferfefbp.supabase.co`).

Android retains its published application ID, `app.meetapp.mobile`. iOS uses `app.wannajoin.mobile`. Do not rename the Android ID: that would create a different Play Store app.

## Release verification — 19 December 2026

- Canonical project folder: `/home/johan/meetapp`. Autosave is enabled with a 1-second delay.
- Build 4 artifacts contain email/password login and the requested wording removal. Their presence on disk does not prove the phone has updated or that Play review has finished.
- Next candidate: Android **1.0.4 (5)** and iOS **1.0 (5)**. The Me screen displays the native version/build.
- Reviewer email/password login was verified against the live backend using the local web app. Explore, the posting form, deletion confirmation, and sign-out were checked. This is not a physical-device check-in test.
- Google and Apple providers were both disabled in the live Supabase public settings. The candidate only displays social sign-in buttons for providers enabled there; email/password remains available. Provider setup and a real-device round trip must pass before claiming social sign-in works.
- The local cleanup function had been emptied; it has been restored and now aborts if evidence-retention lookup fails. Both Edge Function endpoints respond, but deployed source and the cleanup schedule still need authenticated verification.
- Account deletion now requires a successful `delete-account` response. Profile-only deletion is no longer reported as permanent account deletion.
- The Antigravity history records an Apple Guideline 2.1 request for a physical-iPhone recording and reviewer information. Verify the current App Review message, attach the requested recording, and use working reviewer credentials before resubmission. Never delete the shared reviewer account during a demo recording.
- Current Play review status has not been independently verified in this chat. No store approval is guaranteed.

### Finish Google/Apple sign-in

Configure the provider credentials in Supabase Authentication; keep secrets out of `public/`. Follow the official [Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) and [Apple setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-apple). Allow these app redirects in Supabase:

```text
app.meetapp.mobile://auth-callback
app.wannajoin.mobile://auth-callback
https://regularjohans.github.io/wannajoin/
```

The app uses PKCE and the Capacitor Browser plugin for native sign-in, handles both cold-start and already-running callbacks, and shows callback errors. Test Google and Apple on the actual devices after configuring the providers. Apple web OAuth credentials require periodic renewal; see the linked provider guide.

Run `npm test` before `npm run cap:sync`. Both native release workflows also run the tests. For a signed iOS artifact without uploading to TestFlight, dispatch `ios-release.yml` with `upload_to_testflight=false`.

**No custom domain or website is needed.** Whenever you want to update Wanna Join? in the future, edit files in `public/`, run `npx cap sync`, bump the version number, and upload a new `.aab` / `.ipa`.

---

## 1. Finish Supabase (2 Minutes, One-Time)

1. **Auth Redirect URLs**: In Supabase → **Authentication → URL Configuration → Redirect URLs**, save both native callback URLs listed above.
2. **Deploy 2 Edge Functions** (Supabase → **Edge Functions → Deploy a new function → Via Editor**):
   - `delete-account` → paste `supabase/functions/delete-account/index.ts`
   - `cleanup-safety-vault` → paste `supabase/functions/cleanup-safety-vault/index.ts` (set a schedule to run hourly or daily so unflagged check-in photos auto-delete after 48h).

---

## 2. Free Privacy Policy & Terms URLs (Zero Domain Needed)

Apple & Google require HTTPS links for Privacy Policy / Account Deletion Info even for mobile-only apps.
- Push this repo to GitHub and enable **Settings → Pages → Source: GitHub Actions**.
- `.github/workflows/legal-pages.yml` automatically publishes **only** your static legal pages (`legal/privacy.html` and `legal/terms.html`) at `https://<your-github-username>.github.io/<repo-name>/legal/privacy.html`.

---

## 3. Google Play Store Submission (`.aab`)

### A. Build Signed `.aab`
Generate your upload keystore once:
```bash
keytool -genkey -v -keystore upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias meetapp
```
Build via **GitHub Actions** (`.github/workflows/android-release.yml` with secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) or locally in **Android Studio** (`npm run cap:android` → **Build → Generate Signed App Bundle**).

### B. Play Console Graphics & Data Safety
- **App Icon (512×512)**: `store-assets/play-icon-512.png`
- **Feature Graphic (1024×500)**: `store-assets/play-feature-graphic-1024x500.png`
- **Data Safety**:
  - **Location (Precise)**: Collected for in-person Safety Handshake check-in, app functionality only, not shared.
  - **Photos & Videos**: Collected (Safety Vault check-in photo auto-deleted after 48h unless flagged; optional mutual-consent reflection snapshot).
  - **Name & Email**: Collected for display name & sign-in (NO gender, NO profile photo).
  - **Delete Account URL**: Your GitHub Pages `.../legal/privacy.html` URL (plus in-app `Me → Delete My Account`).

---

## 4. Apple App Store Connect Submission (`.ipa`)

1. Register Bundle ID `app.wannajoin.mobile` in [developer.apple.com](https://developer.apple.com) and create **Wanna Join?** in App Store Connect.
2. Build & archive via **GitHub Actions** (`.github/workflows/ios-release.yml`) or **Xcode** on a Mac (`npm run cap:ios` → **Product → Archive → Distribute App**).
3. **App Store Icon**: `store-assets/app-icon-1024.png` (already embedded in `ios/App/`).
4. **App Privacy**: Tracking = **No** (`PrivacyInfo.xcprivacy` is included); Data Linked to User (App Functionality only) = Precise Location, Photos or Videos, Name, Email Address, User Content.

---

## 5. Ready-to-Paste Store Listing Copy Sheet

- **App Name**: `Wanna Join?`
- **Subtitle (iOS, max 30 chars)**: `Real activities. Real humans.`
- **Short Description (Play Store, max 80 chars)**: `Join real-world walks, coffee & calls nearby. No profile photos, just activities.`
- **Full Description**:
  > Wanna Join? helps you step away from endless feeds and actually meet humans in the real world—built around concrete, time-boxed activities instead of appearances.
  >
  > • Simple & zero-judgment: No profile photos and no gender fields. Just your first name or nickname, your home city, and the activities you've completed.
  > • Activity-first & time-boxed: Browse or post concrete plans across Walk, Phone Call, Sport, Music, Humane Help, Drink / Coffee, and Other. Phone Calls work across any city with no GPS required.
  > • Mutual Safety Handshake: In-person meetups start only after both participants lock live GPS and capture a live check-in photo stored strictly in a private Safety Vault (auto-deleted after 48 hours unless flagged).
  > • Walk Away Anytime: Every active session includes one-tap Walk Away / End Early and Flag Safety Issue controls.
  > • Humans Out There: Optional post-meetup reflections publish only once mutual consent is recorded.
- **iOS Keywords (max 100 chars)**: `meetup,walk,friends,local,coffee,community,activities,real world,safety,minimal`
- **App Review Notes**:
  > Wanna Join? uses email and password sign-in on the Me tab. Supply the working reviewer account and password separately in App Store Connect; no email inbox or verification code is needed for that account. In-person activities use a mutual Safety Handshake (live GPS + live camera photo uploaded to a private safety-vault bucket). Activities and reflections include Report / Block controls. Account deletion is under Me → Delete My Account. Include the requested physical-device recording and confirm the deployed 48-hour cleanup schedule before submission.

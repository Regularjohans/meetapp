# Wanna Join? — build 6 release handoff

> **Current sign-in release (19 December 2026):** Build 7 replaces email/password with Google and Apple only. Both live providers are enabled and the public web app is updated. Build 6 and its review credentials below are historical. Complete the build-7 physical phone login/callback/deletion test before recording or resubmitting. A dedicated Google reviewer account is still needed for public store review; do not use the owner's personal account. See `SOCIAL_SIGNIN_SETUP.md` for the current release status.

Canonical project: `/home/johan/meetapp`. Public app/policies: https://regularjohans.github.io/wannajoin/ . Contact for support, deletion and safety: **regularjohans@gmail.com**.

## Release identity

| Platform | Identifier | Release |
| --- | --- | --- |
| Android | `app.meetapp.mobile` (preserve existing Play listing) | versionCode 6, versionName 1.0.5 |
| iOS | `app.wannajoin.mobile` | version 1.0, build 6 |

Build from the tested `codex/launch-readiness` branch in `Regularjohans/meetapp`. Use `android-release.yml` for the signed AAB and `ios-release.yml` for the signed IPA. Set `upload_to_testflight=false` to build without uploading; true uploads to App Store Connect, not public release. Never use the older build-4 artifacts for this release.

## Ready-to-paste listing

**Name:** Wanna Join?

**iOS subtitle:** Make plans. Meet people.

**Play short description:** Find people for walks, coffee, sport and calls. Make a plan. Wanna join?

**Description:**

Make a plan. Meet new people. Wanna join?

Find someone for a walk, coffee, a gym session, music, helping out or a phone call. Browse activities near you or post your own with a time and meeting place.

Confirm when you've met, then share an optional story that everyone involved approves. Report, block or end a meetup whenever you need to.

For adults 18 and over.
Support: regularjohans@gmail.com

**iOS keywords:** meetup,walk,friends,local,coffee,community,activities,gym,music

**What's new:** Simpler meetup confirmation and shared stories, with improvements to sign-in and reliability.

## Privacy and app-content declarations

The app privacy manifest and both store-console privacy declarations are updated. Do not claim “no data collected.”

| Data | Purpose / visibility |
| --- | --- |
| Name, email, user ID | Account and app functionality. Display name is public; email is not public. |
| Approximate location (chosen city) | Profile/activity discovery. Public city labels. |
| Precise location | Optional in-person confirmation only. Linked to account, sent once on tapping We've met. Never shown to another user. Deleted on end/completion or scheduled within 15 minutes. No background collection. |
| Other user content | Activity descriptions/meeting places, text stories, approvals, reports. Activities are public; stories require everyone's approval; reports are private. |
| App interactions | Joining, confirmation timestamps/results, completion counts and blocks, for app functionality. |
| Photos/videos | Not collected by build 6. No camera or photo-library permissions; upload policies are disabled. |

No ads, sale of data or cross-app advertising tracking are implemented. Data is sent over HTTPS. Supabase processes app data in the London region. Do not mark precise location as “ephemeral processing” in Google's form: it can be stored temporarily in the database, not only memory. Apply the console's current user-directed sharing/service-provider exceptions accurately to public content and Supabase processing.

Privacy policy and account-deletion request URL: https://regularjohans.github.io/wannajoin/legal/privacy.html

Terms: https://regularjohans.github.io/wannajoin/legal/terms.html

Published child-safety standards: https://regularjohans.github.io/wannajoin/legal/child-safety.html

Set the target audience to adults. Complete each store's rating questionnaire truthfully; the assigned rating is determined by their answers and regional rules. Declare user-generated content and location use. No in-app payments, ads, camera or background location.

## Reviewer instructions

Use the working review account in the store's private review-credentials fields. Never place its password in the public listing or repository. Email/password sign-in is under **Me** and needs no verification code for the existing reviewer account. Google/Apple providers are currently disabled and their buttons are hidden.

1. Open the app, visit **Me**, and sign in with the supplied review account.
2. Browse **Explore** and post an activity under **Post**. Phone calls work across cities without GPS.
3. A second account joins the same activity. In-person participants tap **We've met** within ten minutes while within 200 metres. Grant foreground precise location when prompted. Each sample must be no older than two minutes and have reported accuracy of 100 metres or better. No camera is used.
4. For remote testing, choose **Phone call only**; both accounts tap **We're on the call**. The app arranges calls; it does not provide an in-app voice-call service.
5. **Report Safety Issue**, **Report / Block** and **End Meetup** are in the meetup screen. Report/block are also available on public activities/stories. Blocking from a meetup ends that meetup.
6. Complete the meetup. Enter a text story and tap **Share for Approval**. It remains private until all included participants approve in **Humans Out There**.
7. **Me → Delete My Account** shows an explicit confirmation. Test permanent deletion with a disposable account, not the shared reviewer login. Web deletion requests are also available at the privacy-policy URL without installing the app.

Record the requested physical-iPhone review video with build 6: launch, login, Explore, Post, report/block controls, and the account-deletion confirmation. Add the two-person confirmation/story flow if possible. A browser demo or simulator recording does not replace a request for a physical device. The current Guideline 2.1 message was verified in App Store Connect: Apple explicitly requires this recording and physical-device testing before resubmission.

## Before public launch

- Confirm the signed build is installed on a real iPhone and Android device. Test denied location and accurate location outdoors, two accounts, reports, block/end, and deletion with a disposable account.
- Upload build 6, replace screenshots/copy showing camera, vault, or photo capture, and update App Privacy/Data Safety/app-access answers. Existing brand icons can stay. Store console completion and review acceptance must be verified there.
- Keep review credentials working and supply the requested video privately in App Store Connect.
- Monitor both `content_reports` and `safety_flags` in the Supabase dashboard plus the public email. Investigate reports, remove prohibited posts and ban abusive accounts. A basic server-side phrase filter rejects some explicit abuse in public names, cities, activities and stories. It is deliberately limited and does not replace human moderation; expand the private blocked-term list based on real reports. No automatic email alert or fixed response-time promise is configured.
- The `wannajoin-expire-meetup-locations` cron job must stay enabled every five minutes. A successful scheduled execution was verified on December 19, 2026. The legacy photo cleanup job remains disabled. Verify cron successes after deployment.
- Supabase currently warns that leaked-password protection is disabled. The dashboard says this feature requires the Pro plan; no paid upgrade was made. This is separate from the photo-free release.

This handoff prepares the app and submission material; it does not establish approval or guarantee a flawless review.

## Policy references checked

- Apple review guidelines: https://developer.apple.com/app-store/review/guidelines/
- Google user data policy: https://support.google.com/googleplay/android-developer/answer/10144311
- Google's in-app and web account deletion requirements: https://support.google.com/googleplay/android-developer/answer/13327111

## Verified delivery status (December 19, 2026)

- Signed Android build 6: GitHub Actions run 50499715583 succeeded. File: `store-assets/wannajoin-play-v1.0.5-build6-signed.aab`.
- Signed iOS build 6: run 50501493264 rebuilt the tested commit `44b5a90` and uploaded successfully to App Store Connect with no errors. File: `store-assets/wannajoin-ios-v1.0-build6.ipa` matches that uploaded artifact. Apple processing has completed and build 1.0 (6) is Testing for the existing Internal Testers group. It has not been resubmitted for public App Store review.
- Apple's upload returned two future-requirement warnings: from April 2027 it requires a minimum deployment target of iOS 15 and the iOS 27 SDK/Xcode 27. Build 6 uses minimum iOS 14 and iOS 26.5 SDK; Apple accepted this December 2026 upload. Update the build toolchain before that deadline.
- Packaged assets checked: correct iOS bundle/build, new meetup flow, local Supabase library, public support email, and no camera/photo usage keys. Android manifest has no camera or background-location permission. Android target SDK is 36.
- 37 unit tests pass, and transactional database integration tests pass. Reviewer email/password login verified in the browser.
- The public PWA and legal pages are deployed on both repository Pages sites. The canonical URL above serves the new privacy policy.
- Google Play production access is blocked: console shows 1 tester; it requires at least 12 continuously opted-in testers for 14 days before applying for production. No public launch is possible yet.
- Google Play listing copy and three current screenshots have been saved for review. New screenshots in `store-assets/screenshots/build6-play/` are direct captures of the app in local Demo Mode; they contain illustrative content. The older screenshot folders are historical and show retired features; do not reuse them.
- A foreground precise-location declaration was saved for review, accurately describing one-time access and API 36. Before targeting Android 17/API 37, implement the native Android location button; do not simply raise the target SDK.
- Google Play Data Safety now declares account data, city, temporary precise location, app interactions and text content; photos were removed. The canonical privacy URL is supplied for account/data-deletion requests.
- Google Play review access now contains two working email/password accounts and two-person meetup instructions, replacing the outdated magic-link instructions. Credentials are stored only in private review fields, not this repository.
- Android build 6 was uploaded to the existing Alpha closed-test track. Build, listing text/screenshots and Data Safety changes were submitted together; the console now shows changes under review, with automated checks preceding review. This is a closed-test release, not production. Validation found no blocking errors; its only warning concerns a deobfuscation file, which is not generated because `minifyEnabled` is false. Google reports a 3.41 MB new-install download.
- The Play public support email and child-safety contact are both verified as `regularjohans@gmail.com`.
- Apple listing description, subtitle, keywords, review credentials/notes and private review contact have been saved. Build 6 is selected. Public release is manual so physical-device testing can happen first.
- Apple App Privacy now declares name, email, user ID, coarse/precise location, other user content and product interaction for app functionality, linked to the account and not used for tracking. Photo/video collection was removed. Age rating remains 18+ (regional equivalents); UGC/social capabilities and shared location are declared.
- Apple screenshots showing retired features were replaced with two current iPhone-layout captures; one current iPad-layout capture was added. Files are in `store-assets/screenshots/build6-apple/`. These are direct browser renders of the app in Demo Mode, with illustrative content, not photographs or physical-device recordings. Replace with real-device captures if testing reveals platform differences.
- TestFlight beta description, feedback email, privacy URL, review contact/credentials and build-specific outdoor test instructions are saved. The existing internal group has access to build 6; invited testers still need to accept their invitation and install it.
- The old App Review reply draft was corrected for build 6 and saved as a draft. Apple’s actual Guideline 2.1 request requires a physical-iPhone recording and device QA. No new reply or public App Store resubmission was sent without that recording.
- Android build 6 is now published and shown as available to internal testers on track `4700027638385299020`. The existing Wanna Join? tester list is enabled. The internal invitation page was verified for the account used in Play Console. Installation may take time to propagate.
- Public descriptions and release notes were shortened on both platforms at the owner's request. The Play release name is now simply `6 (1.0.5)`. The revised Play listing was submitted for review; the closed-test review remains separate from the available internal build.
- Both signed release artifacts were checked and point to the same live backend. No app-code changes or rebuild were needed for these store updates.

## Live outdoor test

Android internal invitation: https://play.google.com/apps/internaltest/4700027638385299020

1. On Android, open the invitation with an email already on the Wanna Join? tester list, accept it, and install/update to 1.0.5 (6). Internal testing does not count toward Google's separate 12-person/14-day closed-test requirement.
2. On iPhone, accept the existing TestFlight invitation and install Wanna Join? 1.0 (6).
3. Create or sign into separate app accounts under Me. Both releases use the live backend; do not use Demo Mode or the shared store-review accounts for personal testing.
4. One person posts a walk with your city, time and public meeting place. The other joins. With internet and precise foreground location enabled, both tap We've met while together outdoors, within ten minutes.
5. Complete the meetup, add an optional story, and approve it from both accounts. Test report/block/end on a separate disposable meetup.
6. Record the physical-iPhone flow for Apple, including launch, registration/login, posting, report/block and deletion with a disposable account. Attach it before resubmitting the public App Store version.

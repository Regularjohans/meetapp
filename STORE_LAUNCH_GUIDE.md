# Wanna Join? — build 6 release handoff

Canonical project: `/home/johan/meetapp`. Public app/policies: https://regularjohans.github.io/wannajoin/ . Contact for support, deletion and safety: **regularjohans@gmail.com**.

## Release identity

| Platform | Identifier | Release |
| --- | --- | --- |
| Android | `app.meetapp.mobile` (preserve existing Play listing) | versionCode 6, versionName 1.0.5 |
| iOS | `app.wannajoin.mobile` | version 1.0, build 6 |

Build from the tested `codex/launch-readiness` branch in `Regularjohans/meetapp`. Use `android-release.yml` for the signed AAB and `ios-release.yml` for the signed IPA. Set `upload_to_testflight=false` to build without uploading; true uploads to App Store Connect, not public release. Never use the older build-4 artifacts for this release.

## Ready-to-paste listing

**Name:** Wanna Join?

**iOS subtitle:** Real activities. Real humans.

**Play short description:** Find people for walks, coffee, sport and calls. Make a plan. Wanna join?

**Description:**

Wanna Join? makes it easy to plan something simple with other people: a walk, coffee, a gym session, music, helping out, or a phone call.

Browse nearby plans or post your own. Choose a time and meeting place, then join in. Profiles use a name and city. There are no photos to upload.

When you meet, both people tap “We've met.” A one-time, private location check confirms that your check-ins were nearby. Phone calls use mutual confirmation without location. Check-in is not identity verification or a guarantee of safety.

Report a problem, block someone, or end a meetup whenever you need to. Meet in public places and use your own judgment.

Afterwards, share an optional text story in Humans Out There. Everyone included must approve before it becomes public. Your precise check-in coordinates never appear in the story.

For adults 18 and over. Support: regularjohans@gmail.com.

**iOS keywords:** meetup,walk,friends,local,coffee,community,activities,gym,music

**What's new:** Photo-free meetups: confirm together with a private location check, share text stories by mutual agreement, and keep report, block and end-meetup controls close at hand.

## Privacy and app-content declarations

The app privacy manifest is updated, but store-console answers must also be updated independently. Do not claim “no data collected.”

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

Record the requested physical-iPhone review video with build 6: launch, login, Explore, Post, report/block controls, and the account-deletion confirmation. Add the two-person confirmation/story flow if possible. A browser demo or simulator recording does not replace a request for a physical device. Review history previously indicated this video was requested; confirm the current message in App Store Connect before resubmission.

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
- Signed iOS build 6: run 50501493264 rebuilt the tested commit `44b5a90` and uploaded successfully to App Store Connect with no errors. File: `store-assets/wannajoin-ios-v1.0-build6.ipa` matches that uploaded artifact. This is an upload for Apple processing, not confirmation of TestFlight availability or App Store review submission.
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
- Apple browser console currently requires sign-in. Its privacy answers, review messages, screenshots and final submission still need verification there.

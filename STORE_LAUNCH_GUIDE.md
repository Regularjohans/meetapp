# Wanna Join? — build 15 delivered to testers and public release handoff

Status: **20 December 2026, build 15 delivered to both tester platforms**. Android **1.0.14 (15)** is available in Google Play internal testing (release 10, updated 22:35 Oslo). iOS **1.0 (15)** is valid and in TestFlight beta testing (verified 22:40:54 Oslo). Both packages match source `438c6c9a616245202bdc9ebf2d53ebe88b696d18`. App Store version 1.0 selects build 15 in its manual-release draft. No new store review was submitted; neither store is publicly released.

**21 December blocker:** Johan reported persistent Android startup failure on a normal launch of his usual account: “Could not restore your sign-in. Check your connection and try again.” Try again does not recover. Build 16 is prepared with safe saved-session recovery, isolated optional native-shell errors and his requested author-only **Remove post** control. The exact phone-side cause remains unconfirmed; a physical-device cold launch is required after updating. Hold external beta review until the corrected candidate is verified; do not remove the real Fiskesuppe post through admin tools.

**Julie’s TestFlight access:** read-only verification run `50683081316` confirmed exactly one existing Julie tester in Internal Testers with access to **1.0 (15)**. No tester, role or account settings changed. Both phones can update now; physical notification delivery and the two-person approval flow still need testing.

**Purpose:** Post activities you’re about to start, so people nearby can join if they want to. The audience is adults 18+ looking for spontaneous activities nearby.

Canonical project: `/home/johan/meetapp`, branch `codex/launch-readiness` in `Regularjohans/meetapp`. Public app: https://regularjohans.github.io/wannajoin/ . Support, deletion and safety contact: **regularjohans@gmail.com**.

## First 20 testers — invitation setup, 21 December 2026

Johan authorized preparing public TestFlight access and Android invitations for a small beta on 22 December. Feature development remains paused for this distribution task.

Android's current **internal** invitation is **https://play.google.com/apps/internaltest/4700027638385299020**. Johan expanded the saved **Wanna Join?** list from 2 to **15 accounts**; it is selected for both internal and closed Alpha testing. Play Console confirms internal **1.0.14 (15)** is active, so those listed accounts can use the internal invitation and opt in with the same Google account used in the Play Store. The unrelated tester list remains unselected. Closed Alpha still serves build 6; its build 15 release explicitly says it has not been submitted for review. Share the internal link for the current app. Internal participation does not count toward the separate closed-test production requirement, and 15 listed addresses do not mean 15 opted-in testers.

Apple external group **Wanna Join? Beta** (`403924e4-b935-446f-9060-77fbc678114a`) now has **build 15 assigned**, a **50-person** public-link limit and no device filters. Its enabled invitation is **https://testflight.apple.com/join/n2vRQNBH**, but the public landing page currently says **“This beta isn't accepting any new testers right now.”** Build 15 remains `READY_FOR_BETA_SUBMISSION`, with **no beta review submitted**. The group, link, beta purpose description and What to Test were saved by preparation run `50693435155`. Julie's internal group, the manual public-store draft and mainland-China exclusion were verified unchanged.

Final preparation run `50693621838` succeeded at **21 December 00:17 Oslo**, including refreshed beta-review notes explaining the current social sign-in, one-time physical meetup location check and participant approvals. All four review contact fields, description, privacy URL, feedback email and What to Test are populated. The beta review's sign-in requirement remains correctly enabled.

A working separate Google/Apple reviewer login must replace the obsolete app email/password route before beta review submission. Johan reconfirmed that **regularjohans@gmail.com stays private**. He completed **wannajoinsupport@gmail.com**, verified on Google's account page on 21 December under **Wannajoin reviewtestaccount**. The browser still had his personal account selected by default; the new account is a separate signed-in account, and no personal-account password was changed. App sign-in with the new account and entry into Apple's private reviewer fields are still pending. User-handled password/verification/terms steps are complete, and no password was added to project files. After the new account is verified in the app, enter its current credentials directly in **TestFlight → Test Information → Beta App Review Information → Username/Password** (`demoAccountName` / `demoAccountPassword`) and submit the corrected candidate for beta review. Only describe the public invitation as ready to share for installation after Apple approves external testing and the landing page offers the build. Public App Store submission remains separate.

Read-only inspection `50801007846` at **21 December 13:31 Oslo** reconfirmed build 15 remains `READY_FOR_BETA_SUBMISSION`, no beta submission exists, all required beta contact/public metadata is populated, the manual draft still selects 15 and mainland China remains excluded.

## Build 16 preparation — 21 December 2026

Android **1.0.15 (16)**, iOS **1.0 (16)** and service-worker cache **v24** are prepared. All **216 unit tests** and **15 startup browser scenarios** pass; focused post-removal browser checks cover cancel, failed request/retry, successful removal and navigation during deletion. The synthetic hosted SQL rollback fixture passed author/non-author/anonymous permissions, notification/outbox cleanup and preserved meetup history. Migration `20261221123716_author_remove_public_posts.sql` is applied; only authenticated authors can delete their posts. Security advisor findings are unchanged. The real Fiskesuppe post is untouched. Build upload/distribution is still pending.

## Store status and next actions

| Store | Verified state | Next action |
| --- | --- | --- |
| Google Play | Production access remains unavailable. The last verified closed-test count is **0 opt-ins**; the selected list now has **15 accounts** after Johan's additions. Build 15 is available to internal testers. Closed build 15 / Alpha `1.0.14 (15)` is saved for full rollout as release 10, replacing the prior build 14 candidate. Publishing overview shows six changes **not submitted for review**; closed build 6 remains active until review. The saved package includes the release, one-country removal, listing copy/screenshots and Data Safety; the location declaration is saved as additional review information. | After phone testing and reviewer-access readiness, submit the saved closed-test package and enroll at least **12 testers continuously for 14 days**, then apply for production access. Being on the email list is not an opt-in. |
| App Store Connect | App `6849314407`, version `1.0`, is `PREPARE_FOR_SUBMISSION` with build 15 selected and `MANUAL` release mode and a known physical-iPhone recording request from the earlier unresolved review. App Privacy now publishes eight collected data types, including account-linked Device ID for app functionality with no tracking. | Complete the physical-iPhone checks/recording and verified reviewer access, then submit the prepared version. No public submission has been sent. |

The publishing overview confirms build 15 saved for a full closed-test rollout, with six changes awaiting review submission. No review submission was made.

Closed-test opt-in: **https://play.google.com/apps/testing/app.meetapp.mobile** . An internal tester must first opt out of the internal test, then opt into the closed test; internal participation does not satisfy the closed-test requirement. [Google's testing-track instructions](https://support.google.com/googleplay/android-developer/answer/9845334).

Two review items remain unresolved: a tested dedicated Google reviewer account and Apple’s requested physical-iPhone recording. No recording was found in the local release assets. The old app email/password review credentials do not work in the current social-login interface. The attempted Antigravity CLI inquiry failed before delivering a message; no Google reviewer account was verified through it. See `SOCIAL_SIGNIN_SETUP.md`.

## Startup and shared-experience approval — build 15

Frozen source `438c6c9a616245202bdc9ebf2d53ebe88b696d18` opens normal signed-in launches on **Activities** and signed-out launches on the Google/Apple sign-in screen, retaining age/Terms consent. Deliberate notification links survive sign-in. Repeated SDK sign-in events preserve open forms. Session restoration no longer waits for a remote user/profile read or phone push registration; profile setup is coalesced in the background, retried before dependent writes and protected against account changes. An Activities connection failure has an in-place retry without losing sign-in.

Completing a confirmed meetup opens the experience prompt. The other confirmed participants receive **post_approval_requested**, open the full proposed post with its author’s name, and choose **Approve** or **Decline**. The one shared post per meetup stays private until everyone included approves. A decline keeps it private; the author can edit and request a fresh review. Each decision is bound to the displayed content revision. Stale decisions require reloading, direct client consent updates are denied, and edits reset approvals. Private phone alerts use a generic body, never draft text. Master notification preferences, activity mute and blocks apply; the public New posts switch does not suppress a private participation request.

Migration `20261220213025_shared_experience_approval_requests.sql` is applied, and `activity-push` version **6** is active. Seven hosted SQL regression suites ran inside rolled-back transactions; no test accounts, draft alerts or historical notification backfill remain. Security advisors have no new findings. Existing public `complete_activity` and unused email/password leak-protection warnings remain documented. Older clients must update to build 15 to respond to posts with the required preview revision.

All **194 unit tests** passed. Thirteen isolated full-app startup browser scenarios cover sign-in routing, preserved forms/deep links, profile failures/races, local connection retry, and stalled/failed push registration. Approval browser checks cover full escaped previews, exact-revision approve/decline/edit, stale preview recovery, read cutoffs, 320/390/430px layouts, and the completed-meetup prompt. Navigation/comments, public-post notifications, native GPS retry and portrait/landscape safe-area regressions passed. Automated browser checks made no real-account requests or writes. Physical two-phone delivery and approvals still need testing.

Both native build jobs succeeded: Android `50682614354`; iOS `50682617841`. Both artifacts match all 39 public files from the frozen source, including SW23, native safe areas and production push configuration. Android **1.0.14 (15)** is available in internal release 10 (20 December, 22:35 Oslo). Apple TestFlight/Julie verification `50683081316` succeeded at 22:40:54 Oslo: build `267e2d0d-1573-4619-b0e7-773dc507e2b8` is `VALID` / `IN_BETA_TESTING`, with Julie’s existing access confirmed. Manual-draft selection `50683084728` succeeded at 22:40:45: build 15 selected, `MANUAL` / `PREPARE_FOR_SUBMISSION`, mainland China excluded and all other territory settings preserved. Canonical web commit `b6b9ce73d340ebe396bd1c923b50b7ff0112e85d`, Pages `50682652352`, service worker v23 is live: all 39 deployed files and 38 cached assets match source, and deployed startup/approval/GPS checks passed without real-account writes. See `outputs/app-preview/web-v23-*-verification.json` in the workspace for evidence.

## iPhone location recovery and safe areas — build 14

Final source `0b7afd79c2dd019bd0f9211b94a9475732192d86` fixes the reported iPhone check-in failure. Permission denial now restores **Try again** immediately without waiting for meetup data, keeps one inline recovery message, and preserves that button across automatic refresh ticks while offline. iPhone and Android have separate Settings instructions. Native permission denial, disabled services, restrictions and timeout errors are distinguished. The native GPS deadline starts after the permission dialog and stops waiting after 12 seconds; late responses cannot submit check-in coordinates. A saved check-in followed by a failed refresh offers a refresh action instead of requesting GPS again. Leaving the view during a pending GPS request cannot submit a stale check-in.

CSS now owns the device safe-area spacing: the header clears the status bar, landscape sides are protected, and iOS `contentInset: never` with an explicit status-bar overlay avoids double insets. Both exported native packages must include this configuration. The layout is verified through browser safe-area emulation; a physical iPhone check is still needed. Existing precise-location/participant confirmation rules, phone-call confirmation and optional posting pins are unchanged; no new backend migration, permission or data collection was introduced.

All **181 unit tests** passed, including 25 focused GPS cases. Browser checks passed for denied/granted/timeout recovery, offline refresh, late GPS, navigation away, failed-save retry, successful handshake/completion/story flow, optional meetup pins, and portrait/landscape safe-area layouts. No live-account writes were used. Service worker v22 supersedes the preliminary v21 web update. Preliminary native runs `50680838365` / `50680841622` were cancelled before artifact or Apple upload; only the replacement runs from the final source may be distributed.

Canonical web `20cc98ec6a590f2802b3a7354d88d065875a8eb8` is live through Pages run `50681029439`. All 39 deployed files and 38 v22 cached assets match final source `0b7afd79`. Published GPS recovery, safe-area layout, navigation and social sign-in checks passed without live-account requests or writes. Preliminary web commit `d38a865` / Pages `50680878420` (v21) is superseded.

## Meetup time and duration — build 13 (retained in build 15)

Source `884939de5f2a1a50192fbc4c8778d772f11dc0be` gives posting and editing two separate controls: **Meetup time**, using the native time picker, and **Duration**, using hours and minutes. Changing either preserves the other; the end time is calculated automatically. Existing activities retain their exact saved duration, including arbitrary minute values. The existing positive-duration and before-midnight rules remain enforced. No database migration or notification changes are needed.

All 156 unit tests and the duration, activity-edit/likes and category browser suites passed. The duration suite covers real local-demo save/reopen, minute carry, invalid boundaries, retry after a failed save, and create/edit layouts at 320, 390 and 430 pixels. Service worker v20 delivers the updated controls to web users. Delivered native versions are Android **1.0.12 (13)** and iOS **1.0 (13)**; see the current status above for verified availability.

The prior canonical web `f3e897daca029ed0258f10a30d1715a5f9654da5` deployed through Pages run `50673392791` and is now superseded by v22. All 39 deployed files and all 38 v20 cached assets match the frozen build-13 source. Published create/edit duration controls, mobile layout and navigation passed with no live-account writes or runtime errors.

## Notification update — build 12 (retained in build 15)

Source `fd81b5a3dc9ee6216373ce455ae0c5a3028647a5` adds one Notifications section in Profile: All notifications, New activities with optional searchable categories, and New posts. All default to on. Empty category selection means all; multiple selected notification categories match ANY, while existing Activities filters still require ALL selected categories. OS permission remains necessary; no prompt appears just from opening the app.

Six kinds are connected: comments, activity edits, host likes, host joins, new activities and newly published posts. New activity/post alerts exclude their author and respect account settings, blocks and activity mute. Story drafts stay quiet until the existing approval flow actually publishes them. Host alerts are once per person/activity/action to avoid repeated unlike/re-like or leave/rejoin noise. Disabling notifications consumes suppressed unread/queued notices; re-enabling does not send a backlog.

Migration `20261220181843_activity_notification_preferences_and_events.sql` and `activity-push` worker v5 are deployed. All 156 unit tests, notification/category/navigation/editing browser checks and six hosted rollback SQL suites passed. The migration also prevents account deletion from failing when shared stories are already being cascaded away with their host or author. Ownership RLS and server-only push authentication remain intact; security advisors show only the previously documented findings. Automated verification sent no real-device notifications, and all synthetic fixtures rolled back.

The prior canonical web `a4fff60b6e07fac11b8606521a945161f7080279` deployed through Pages run `50662328532` and is now superseded by v20. All 39 deployed public files and all 38 v19 cached assets match the frozen source; Profile settings, error recovery and the three-tab/social-login flow passed without runtime errors or live-account writes.

## Category update — build 11 (retained in build 15)

Source `4511be6` adds 80 predefined categories, searchable create/edit selection, removable pills and Activities filters that require every selected category and combine with text/day filters. Up to 12 categories can be saved; Phone Call counts toward that total. Aliases such as `2on2` and `two on two` find the canonical **2 on 2** category. Free/Fee are descriptive tags; no payment processing was added.

Migration `20261220173940_expand_activity_categories.sql` is applied. The full 135-test unit suite (including three added service-worker tests), category and existing activity-edit browser suites, and category/activity-editing/handshake rollback SQL fixtures passed. Mobile layouts were checked at 320, 390 and 430 pixels. The update retains the existing categories, host permissions, notification fanout and meetup guards. The v18 cache installer now consumes response bodies as downloads arrive and discards incomplete installations; a controlled previously cached v17 → v18 browser check passed.

Johan reports build 10’s three tabs, comments and likes working on Android. Johan confirmed that both he and Julie updated to build 11 and categories and filtering work on Android and iPhone. The prior canonical web `c505f09` was deployed through Pages run `50658572025` attempt 2. Fresh-browser checks verified all 38 v18 assets cached, the new category modules, dropdown selection/removal and the three-tab/social-login flow without runtime errors. Build 11 has now been superseded by build 15. Closed Alpha build 15 is saved but not submitted for review; the saved mainland-China removal and other pending listing/privacy changes remain in the six-change review package.

## Release identity and implemented behavior

Both exported build 15 artifacts passed checks against all 39 tracked public app files from source `438c6c9a`, including startup routing, preview-bound approvals, GPS recovery, safe-area spacing, duration controls, categories, notifications, account deletion, legal pages and service worker v23. The packaged iOS safe-area configuration is also verified. The iOS app privacy manifest is present in the exported IPA. Android internal availability and Julie’s iOS TestFlight access are verified. This is test distribution.

| Platform | Identifier | Build 15 version |
| --- | --- | --- |
| Android | `app.meetapp.mobile` — preserve the existing Play listing | versionCode `15`, versionName `1.0.14` |
| iOS | `app.wannajoin.mobile`; App Store Connect app `6849314407` | version `1.0`, build `15` |

`android-release.yml` produces a signed AAB artifact. `ios-release.yml` produces a signed IPA and, when enabled, uploads it to App Store Connect. Neither workflow submits or publishes a public store release.

The release candidate has three bottom tabs: **Activities**, **Posts**, and **Meetups**, with profile at the top. Activities can be joined or liked independently. Hosts can edit their activity's text, place, date, time, categories and duration; an optional meetup pin can be added with **Use my location**, opened in a map, or removed. Existing meetup confirmation and completion history are preserved.

Any signed-in user can read and write activity comments without joining. New comments notify joined participants. Saved activity changes notify the distinct set of current participants, people who liked the activity and people with comments on it, excluding the editor and respecting mute/block settings. New likes and joins notify the host. New activities and public posts notify members according to their Profile settings. There are no private messages. In-app notifications and native FCM/APNs delivery are configured; physical-phone background delivery remains unverified. See `PUSH_NOTIFICATIONS_SETUP.md`.

## Listing copy for the next release

**Name:** Wanna Join?

**iOS subtitle:** Spontaneous activities nearby

**Play short description (80 characters):** Post activities you’re about to start, so people nearby can join if they want to

**Description:**

Post activities you’re about to start, so people nearby can join if they want to.

Going for a walk, grabbing coffee or heading to the gym? Post your activity with a time and meeting place. Browse nearby activities, like one, join if you want to, and talk in its shared comments. Phone-call activities are also available.

Keep upcoming and past meetups together. Confirm when you've met, then share an optional story that everyone involved approves. Report, block or end a meetup whenever you need to.

For adults 18 and over. Support: regularjohans@gmail.com

**iOS keywords:** meetup,walk,friends,local,coffee,community,activities,gym,music

**What's new:** Opens Activities when signed in and Google/Apple sign-in when signed out. Preview and approve or decline a shared experience before publication. Fixes location-permission recovery and iPhone header spacing. Set Meetup time and Duration separately when posting or editing. Choose notifications in Profile: new activities in your chosen categories, new posts, or all notifications off. Likes and joins now alert the host, alongside comments and plan changes. Includes an account-deletion fix.

Current listing screenshots show the three-tab social-login interface. Apple metadata and all four current screenshots were verified in run `50647130423`. Updated purpose wording is saved in both stores; Google listing changes and refreshed screenshots are saved pending review. Older build 6 assets remain historical references only. Apple mainland China is excluded and verified. Google’s closed-track “Kina” territory was removed, reducing selected territories from 178 to 177; that change is saved pending review. Hong Kong, Macao and Taiwan are unchanged.

## Privacy and app-content facts

The current repository privacy policy includes comments, likes, edit notifications, meetup pins and push delivery. The earlier build 6 declarations have been revised: Google Data Safety and precise-location declarations covering both saved meetup pins and private check-in are saved pending review, and Apple App Privacy now publishes Device ID alongside the existing seven data types. In particular, precise location is no longer used only for a private, temporary check-in.

| Data | Current purpose and visibility |
| --- | --- |
| Name, email, user ID | Account and app functionality. Display name is public; email is not public. Google and Apple handle provider authentication. |
| Chosen city | Public profile/activity city labels and discovery. |
| Optional precise meetup pin | A host can request their current location once and save it as the activity's visible map pin. It remains until changed, removed, or the activity is deleted. Text meeting places also work without a pin. |
| Separate precise check-in location | Sent on tapping We've met, linked to the account, and private. Removed on end/completion or by scheduled cleanup within 15 minutes. It is not the public meetup pin. No background collection. |
| User content | Activity titles/descriptions/meeting places, signed-in activity comments, text stories, approvals and reports. Stories require all included participants' approval; reports are private. |
| App interactions | Likes, joins, confirmation times/results, completion counts, blocks and notification preferences for app functionality. |
| Push delivery | Android Firebase automatically collects an app-installation identifier and basic app/device software metadata, including before alert permission. Separately, enabled notifications register an account-linked push token/platform with the app backend; FCM or APNs receives the destination token and activity-alert payload, including an activity/public-post title, short comment preview or event summary. Device settings govern lock-screen previews. |
| Photos/videos | Not supported or uploaded. No camera or photo-library permission. |

Android currently targets API 36 (`android/variables.gradle`). When upgrading to API 37 / Android 17, replace transactional precise-location access for the optional pin and one-time check-in with the native Android location button and required manifest flag. Google states this requirement for API 37+; its precise-location declaration timeline lists 27 January 2027 enforcement. Recheck that guidance before the target upgrade. [Google minimum-scope location requirements](https://support.google.com/googleplay/android-developer/answer/17033915).

There are no ads, payments, sale of data, cross-app advertising tracking or background location tracking. Supabase processes app data in London; FCM/APNs deliver native alerts. Stored location records, including saved meetup pins, are not memory-only ephemeral processing.

Privacy policy and web account-deletion request: https://regularjohans.github.io/wannajoin/legal/privacy.html

Terms: https://regularjohans.github.io/wannajoin/legal/terms.html

Published child-safety standards: https://regularjohans.github.io/wannajoin/legal/child-safety.html

The app remains for adults **18+**. Apple’s 18+ rating and Google Play’s 18+ target audience are verified. The separate IARC content ratings, such as Teen / 12, do not replace the app’s 18+ audience restriction. Store answers declare UGC/social capabilities and location. Current features do not introduce private messaging, photos, ads or payments. Keep the console answers consistent with the facts above.

## Current reviewer walkthrough

Supply tested dedicated Google review credentials only in each store's private app-access/review fields. No reviewer credentials are included here. Google/Apple passwords are entered with the provider, not in an app email/password form.

1. Open the final candidate build. Signed-out users see **Continue with Google** and **Continue with Apple** immediately; signed-in users open **Activities**. The same provider button signs in or creates the app account. Accept the 18+/Terms agreement where requested. Reopening must retain sign-in; a deliberate notification opens its activity or post after sign-in.
2. In **Activities**, browse plans or tap **+ Create activity**. Enter a title, description, city, meeting place, date, time and duration. **Use my location** adds an optional visible meetup pin; the text location works without it.
3. Open the activity details/comments. Like or unlike the activity and add a comment without joining. The host can choose **Edit activity**; saving a real change creates one update notification per interested recipient. Saving unchanged details creates none. **Mute notifications** is available in the activity view.
4. In Profile → Notifications, save optional categories or leave them empty for all new activities. New posts and the master switch also default to on. With the receiving phone backgrounded, create a matching activity from the other account, then test likes/joins on a fresh hosted activity and a comment/edit. Host like/join alerts are deduplicated per person/activity/action. Newly published posts notify only after approvals; tapping one opens Posts. Master-off, mute and blocks are respected. Native alerts need OS permission; actual phone delivery remains unverified.
5. In **Meetups**, upcoming plans appear nearest first, with past meetups below. For in-person confirmation both participants tap **We've met** within ten minutes while within 200 metres. Samples must be at most two minutes old with accuracy of 100 metres or better. For remote review, choose a phone-call activity and both tap **We're on the call**; no GPS is needed. The app does not provide an in-app voice-call service.
6. Complete the meetup and use **Share an experience**. Background the other participant’s phone, send the draft and open its private notification. Read the entire post and choose **Approve** or **Decline**. A decline keeps it private; editing resets approvals and asks again. It appears publicly in **Posts** only after all included participants approve the same revision. Repeat in the other direction. Report/block controls remain on activities, comments, posts and meetup participants; meetup controls include reporting and ending the meetup.
7. On a disposable app account, use **Profile → Delete account → Delete My Account**, personally complete permanent deletion and show the successful signed-out result plus any provider-disconnection instructions. Verify the deleted account’s own content is gone from the other phone. Keep reviewer credentials separate from this disposable account. The privacy page also accepts deletion requests without installing the app.

Apple’s recording request covers launch, login, browsing/posting, report/block controls and successful account deletion on a physical iPhone. Record those actions with the final build 15 candidate and attach the recording privately before resubmission. A browser demo or simulator recording does not establish physical-device testing.

## Release audit fixes and ongoing responsibilities

The build 10 source includes the Device ID privacy manifest declaration, accurate Firebase installation-identifier wording, account deletion cleanup for participant/approval identifiers on retained shared stories, and Google OAuth access revocation when the existing session token is available. Google verification matches both the authenticated user’s Google subject and this app’s OAuth audience before revocation; no new provider-token persistence was added. Missing or expired provider tokens do not prevent deleting app data; the app supplies manual provider-disconnection instructions. The updated `delete-account` Edge Function is deployed as version 7 with JWT verification enabled and both shared provider helpers. Packaging fix `a3aaa66` adds `PrivacyInfo.xcprivacy` to the Xcode app resources and makes CI fail if the exported IPA omits the app manifest. The exported build 10 IPA passed verification, including the app manifest and linked, nontracking Device ID.

The hosted deletion migration `20261220155134_clear_deleted_story_participants.sql` is applied. Its rollback-only regression passed: owned activities/pins, comments, likes, notifications/preferences, push jobs/devices, Apple tokens and shared-story identifiers were removed; other authors’ content and publication/consent state were preserved. The 48 targeted auth/deletion unit tests and Deno check passed; the complete 120-test unit suite also passed before commit `9951482`. These tests do not substitute for disposable-account deletion on a phone.

**Developer responsibility:** monitor `content_reports`, `safety_flags` and the public support/safety mailbox; review reports promptly, remove confirmed prohibited content, ban offending accounts and report child sexual abuse/exploitation to the appropriate authorities as required by law. The app stores reports and applies a limited phrase filter; it does not automatically review reports or ban accounts in real time. Published child-safety wording now describes this manual process and includes comments. This ongoing work is required by [Apple’s UGC rules](https://developer.apple.com/app-store/review/guidelines/#user-generated-content) and [Google’s UGC](https://support.google.com/googleplay/android-developer/answer/9876937) and [child-safety standards](https://support.google.com/googleplay/android-developer/answer/14747720), including for an 18+ app.

Still outstanding: tested private Google reviewer access, Apple’s requested physical-iPhone recording, and physical-phone confirmation/completion, disposable-account deletion and background push checks. Johan reported missing like/join notifications after build 11; those events had not been implemented, although both Android and iOS devices are registered. The notification update shipped in build 12 and is retained in build 15, adding host like/join alerts, category-selected new-activity alerts, public-post alerts and simple Profile settings. Migrations `20261220181843_activity_notification_preferences_and_events.sql` and `20261220213025_shared_experience_approval_requests.sql`, plus `activity-push` worker v6, are deployed. The current 194-test unit suite, startup/approval/navigation/GPS/layout browser checks, and seven hosted rollback SQL suites passed. The migration also fixes deletion cleanup for stories already being cascaded away with a deleted host or author. No physical-device delivery is claimed yet. The owner can use an iPhone tonight. Store approval remains a store decision.

## Verification and historical evidence

- **Build 15 Android:** run `50682614354`, source `438c6c9a`, verified `1.0.14 (15)`. Internal release 10 is available (22:35 Oslo). Closed Alpha release 10 is saved at 100%, with six pending review changes including mainland-China removal. No supported devices were dropped; only the existing non-blocking missing-deobfuscation-file warning appeared. Evidence: workspace `outputs/android-build15-live.jpg` and `outputs/android-build15-release-verification.json`.
- **Build 15 iOS:** run `50682617841`, verified `1.0 (15)`. Verifier `50683081316` confirms Julie’s access; draft selector `50683084728` confirms build 15/manual release/China exclusion. Reports: workspace `work/testflight-build15-status/build15.json`, `work/appstore-draft15/draft.json`, and `work/build15-native-verification.json`.
- **Build 15 web:** public `b6b9ce73`, Pages `50682652352`, SW23. All 39 deployed files and 38 cached assets match source. Deployed startup, approval and GPS recovery checks passed with no live-account writes.

- **Build 14 Android:** source `0b7afd79`, run `50680991920`, verified `1.0.13 (14)`. Internal release 9 became available at 22:20 Oslo; closed Alpha release 9 was saved at 100% with six pending changes including mainland-China removal. No review submission.
- **Build 14 iOS:** run `50680995234`, verified `1.0 (14)`. TestFlight verifier `50681454486` confirmed Julie’s existing access at 22:22 Oslo. Draft selector `50681457911` confirmed `VALID`, selected build 14, `MANUAL` / `PREPARE_FOR_SUBMISSION`, mainland China excluded and other territories preserved.
- **Build 14 web:** commit `20cc98ec`, Pages `50681029439`, SW22. All 39 deployed files and 38 cached assets match final source; now superseded by SW23. Preliminary SW21 and cancelled pre-upload native builds are documented above.

- **Build 13 Android:** run `50673341570`, source `884939de`, verified `1.0.12 (13)`. Internal release 8 is available (20 December, 21:06 Oslo). Closed Alpha release 8 is saved at 100%, with six pending review changes including the preserved mainland-China removal. The only warning is the existing missing deobfuscation file; no supported devices were lost.
- **Build 13 iOS:** run `50673344948` uploaded verified `1.0 (13)`. Build `f085e722-6f99-4b0a-9ef1-50147056d365` is `VALID` / `IN_BETA_TESTING`. Verifier `50673758594` confirms Julie’s existing access at 21:09 Oslo. Draft selector `50673761562` confirms build 13, `MANUAL` / `PREPARE_FOR_SUBMISSION`, mainland China excluded and all other territory settings preserved.
- **Build 13 canonical web:** public commit `f3e897d`, Pages `50673392791`, v20; all 39 deployed files and 38 cache assets match the source. All 156 unit tests and three focused browser suites passed. No real-user writes were made by automated checks.

- **Build 12 Android:** run `50662300477`, source `fd81b5a`, verified `1.0.11 (12)`. Play internal release 7 became available on 20 December at 19:24 Oslo and is now superseded by build 13. Its closed candidate was also superseded before submission; it was saved at 100%, with six pending review changes and the mainland-China removal preserved. Only the existing non-blocking missing-deobfuscation-file warning appeared; no supported devices were lost.
- **Build 12 iOS:** run `50662303581` uploaded verified `1.0 (12)`. Build `5255cca0-6c6c-4b5c-9c31-2932f87a6659` is `VALID` / `IN_BETA_TESTING`. Verifier `50662712947` confirms Julie’s access. Draft selector `50662716463` confirmed the prior build-12 draft, now superseded by build 13, `MANUAL` / `PREPARE_FOR_SUBMISSION`, mainland China excluded and all other territory settings preserved.
- **Build 12 canonical web:** public commit `a4fff60`, Pages `50662328532`, v19; all 39 deployed files and 38 cache assets match source.
- **Before public submission:** Apple’s saved review notes still refer to build 10. Refresh those notes for final build 15, attach the requested physical-iPhone recording and supply tested private reviewer access. Do not change ordinary social sign-in to work around reviewer administration.

- **Build 11 Android delivery, 20 December:** run `50658554668`, source `4511be6`, produced verified Android `1.0.10 (11)`. Play internal release 6 became available at 18:49 Oslo and was superseded by build 12. Its closed candidate was likewise superseded before review submission.
- **Build 11 iOS delivery, 20 December:** run `50658557992`, source `4511be6`, produced verified iOS `1.0 (11)`. Build `75348a4a-7890-49f1-a983-668e41038a5e` is `VALID` / `IN_BETA_TESTING` for the existing Internal Testers group. Verification run `50659062620` and draft-selection run `50659065587` succeeded. The draft then selected build 11 and has since moved to build 13; it remains `PREPARE_FOR_SUBMISSION` / `MANUAL` with China mainland excluded.
- **Build 11 canonical web:** public commit `c505f098de16881010ebd119a2b0cb42552b3bbd`, Pages run `50658572025` attempt 2, was verified with v18 and all 38 cache entries before the v19 update. First deployment attempt failed at GitHub hosting and the retry succeeded without app changes.
- **Cancelled preliminary build 11 runs:** Android `50658187676` and iOS `50658191027` stopped before artifact/App Store upload while the CSS fallback and cache-download fix were completed. They distributed no build.

- **Build 10 Android delivery, 20 December:** run `50647541620`, source `66f69c8`, produced verified Android `1.0.9 (10)`. Google Play internal release 5 became available at 17:06 and was superseded by build 11.
- **Build 10 iOS delivery, 20 December:** run `50647078664`, source `a3aaa66`, produced and uploaded verified iOS `1.0 (10)`. Build `2b55ba73-3354-441a-bcee-52f4c2a30a54` is `VALID` / `IN_BETA_TESTING`; version 1.0 previously selected it in a manual draft, now superseded by build 11. TestFlight verification run `50646944872` attempt 2 and metadata/screenshot run `50647130423` passed.
- **Previous canonical web:** deployment `0daf3fc` delivered service worker v17; a persistent browser upgraded from cache v16 and the legal pages matched current source.

- **Build 9 backend:** rollback-only activity-editing, comments-permissions, push-delivery and meetup-handshake SQL fixtures all passed on 20 December. Temporary accounts, activities and device tokens were removed by rollback. These tests do not establish physical-phone behavior.
- **Build 7 physical sign-in, user-reported on 20 December:** the owner signed in with Google and posted on Android; Julie signed in with Apple on iPhone, saw the post and joined. This evidence applies to those build 7 flows. Johan later reported build 10’s three tabs, comments and likes working on Android; remaining phone checks are still outstanding. Physical meetup completion, disposable-account deletion and native background alerts remain unverified in this handoff.
- **Build 7 delivery, 19 December:** Android run `50534919230` produced `1.0.6 (7)`; iOS run `50540464422` uploaded `1.0 (7)`. Both became available to their internal groups. Julie's iPhone 13 mini installation was recorded. These were test releases.
- **Build 6 delivery, 19 December:** Android run `50499715583` and iOS run `50501493264` succeeded. Build 6 was made available to internal testing and uploaded to the closed Play track. It was not a public App Store release. Earlier email/password reviewer access was tested for that build only.
- **Historical Apple upload warning:** the accepted build 6 upload warned of an April 2027 minimum iOS 15 deployment target and iOS 27 SDK/Xcode 27 requirement. Those were future requirements at the December 2026 upload, not a rejection of that build.
- **Historical store metadata:** build 6 privacy declarations removed photos and declared account data, city, precise location, text content and interactions. Apple age rating was 18+ with UGC/social and shared-location answers. Build 6 screenshots in `store-assets/screenshots/build6-play/` and `build6-apple/` are browser Demo Mode captures, not physical-device recordings.
- **Historical Apple review:** the December 19 handoff recorded Guideline 2.1 requesting a physical-iPhone recording and device QA. A reply draft was saved, but no replacement recording or public resubmission was sent. The current draft still needs the requested physical-iPhone recording before resubmission.
- **Operational controls already configured:** reports are stored in `content_reports` and `safety_flags`; the developer handles them with the public support email. The private check-in cleanup cron runs every five minutes. FCM/APNs provider configuration and notification dispatch are enabled; provider checks sent no real-device messages.

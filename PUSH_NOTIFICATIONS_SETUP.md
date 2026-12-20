# Activity and post notifications

The app has durable in-app notifications and native background alerts through FCM on Android and APNs on iOS. There are no private messages.

Build 15 adds private shared-experience approval requests to the existing notification setup. Profile still has one Notifications section: a master switch, New activities, an optional searchable category selection, and New posts. These settings and their saved values are unchanged. All switches default to on. An empty category selection means all new activities; several selected categories match ANY selected category. Existing Activities feed filters still match ALL selected categories. Native alerts also need OS permission.

The seven event kinds are `comment`, `activity_updated`, `activity_liked`, `activity_joined`, `activity_created`, `post_published` and `post_approval_requested`. Existing comment, edit, host like/join, new-activity and public-post alerts keep their behavior. The new private request goes only to the other confirmed participants recorded for that completed meetup. Authors do not receive their own alerts. Master-off, per-activity mute and blocks apply; the New posts switch controls public-post discovery and does not disable private approval requests. Host like/join notices remain deduplicated per person/activity/action. New events only: neither historical activities nor existing drafts are backfilled.

Opening a private request shows the full current experience before Approve or Decline. Each response sends that preview's `content_revision`; stale previews cannot approve, decline or overwrite changed text. A decline keeps that revision private and retires pending requests. An actual author edit resets approvals/declines, creates a new revision and requests review again; unchanged saves and repeated decisions do not send duplicate alerts. Publication still requires every recorded participant's approval. The author can see declined status without an additional broadcast.

## Implemented and verified

- Native Capacitor Push Notifications plugin 7.0.7, iOS registration callbacks and entitlement, Android notification channel/icon, and activity/post deep links. Private approval alerts use the post destination and the generic body “Review a shared experience”; private reflection text is never included in a push payload.
- Permission is requested after a deliberate join/create/like/comment or the Profile enable action, not on first launch. The account master switch prevents action-triggered prompts when off. Already-authorized devices register on launch without another prompt. Android 12 and earlier cannot reliably expose OS display permission through this existing Capacitor API; phone settings remain authoritative.
- Device bindings are removed before sign-out. Switching accounts removes pending deliveries for the previous owner of that token.
- Private device table and leased delivery outbox, populated transactionally from each recipient notification. Ordinary clients cannot list device tokens or claim deliveries.
- Delivery rechecks read status, source eligibility/publication, category/account preferences, membership where relevant, mute and blocks. Private approval requests additionally require the current content revision and an outstanding response. Approval, decline, edits and publication retire obsolete requests and queued deliveries. Preference changes consume newly ineligible unread notices and skip queued deliveries, preventing an off/on backlog. Deleted sources/accounts cascade to queued jobs. Temporary failures retry; expired/unregistered tokens are removed.
- Approval-request reads use `mark_post_approval_requests_read(post_id, through_created_at)`, separately from public-post reads. Only a displayed preview's matching content revision and fetched notification cutoff are consumed; newer requests and other posts remain unread.
- The latest 11 provider delivery tests pass, covering all seven kinds, activity/post destinations, forced generic private-approval bodies, destination validation and provider error handling. Native tests also cover routing, master-off permission behavior and registration/account switching. The Edge Function passes Deno type checking.
- Live database rollback-only fixture passed for device privacy, notification fanout, account rebinding, read/mute/block/leave suppression, exclusive leases, retry completion and device unregistration. No fixture accounts, comments, tokens or deliveries persisted.
- Hosted migration `20261220213025_shared_experience_approval_requests.sql` is applied, following `20261220181843_activity_notification_preferences_and_events.sql`. All seven hosted rollback suites passed: shared-experience approval, notification preferences/events, activity editing, meetup handshake, account deletion, comment permissions and push delivery. Coverage includes private participant-only previews, stale/forged consent rejection, decline/edit reset, unanimous publication, generic claim payloads and deletion without silently publishing a draft. Read-only deployment verification confirmed dispatch enabled, no fixture accounts/notices, no backfilled approval alerts, and direct consent/revision updates plus the old unbound consent body denied to ordinary clients. Advisors report only the previously documented security findings.

## Provider configuration status

Provider credentials were configured on 20 December 2026. All six provider secrets are installed in Supabase. Apple Push Notifications is enabled for `app.wannajoin.mobile`, and the new `WannaJoin_AppStore_Push` distribution profile was verified to contain the production `aps-environment` entitlement. The two GitHub profile secrets were updated, and Android Firebase client configuration is installed. Updated native builds must be installed for physical-device acceptance. Background alerts have not been verified on physical phones. Source, database and provider checks do not establish device delivery.

### Android

1. Done: Firebase is enabled on Google Cloud project `upheld-booking-518220-h3`, with Android package `app.meetapp.mobile` registered.
2. Done: its `google-services.json` is installed as GitHub repository secret `GOOGLE_SERVICES_JSON_BASE64` (base64-encoded file), with the expected package verified. The release workflow validates the package before building. For local builds, place the file at `android/app/google-services.json`.
3. Done: the Firebase Cloud Messaging API is enabled. Dedicated service account `wannajoin-activity-push@upheld-booking-518220-h3.iam.gserviceaccount.com` has the Firebase Cloud Messaging API Admin role. Its uploaded credential expires on **20 December 2027** and must be rotated before expiry.
4. Done: the complete service-account JSON is installed only as Edge Function secret `FCM_SERVICE_ACCOUNT_JSON`. Never ship it in the app or put it in Git. The established Google authentication library obtained an OAuth token successfully, and an FCM HTTP v1 request with `validate_only: true` returned HTTP 200. No message was delivered during this check.

### iPhone

1. Done on 20 December 2026: Push Notifications enabled on Apple App ID `app.wannajoin.mobile` in team `25WN6K2H3T`.
2. Done: created a production APNs key scoped to `app.wannajoin.mobile`. The private key was validated as P-256 and imported using the same established JWT library as the worker.
3. Done: generated `WannaJoin_AppStore_Push` with the existing distribution certificate and updated GitHub secrets `APPLE_PROVISIONING_PROFILE_BASE64` and `APPLE_PROVISIONING_PROFILE_NAME`. The release workflow checks for production `aps-environment` before archiving. [Provisioning run](https://github.com/Regularjohans/meetapp/actions/runs/50642510897) succeeded; the private API key was used only inside GitHub Actions.
4. Done: Edge secrets `APNS_PRIVATE_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_TOPIC` and `APNS_ENVIRONMENT` are installed for this team, app and production environment. A signed production request to a synthetic all-zero device token returned HTTP 400 `BadDeviceToken`, the expected destination rejection, without a provider-authentication error. No real device was targeted; this is not a delivery test.
5. TestFlight and App Store builds use production APNs. Sandbox testing needs a development entitlement/profile and matching sandbox provider configuration.

## Worker activation

The `activity-push` worker is deployed and ACTIVE as version 6, with all seven event kinds and activity/post destinations. It was deployed before the approval-request migration and forces a generic body for private approval alerts. The handler’s existing server-only authentication remains unchanged; unauthenticated POST rejection was previously verified as 401. A read-only diagnosis before the host-notification fix found one registered Android device and one registered iOS device, with an empty outbox and no provider-error rows. The reported missing like/join alerts were caused by absent event triggers, not evidence of a provider delivery failure. Earlier configuration checks returned HTTP 200 with zero deliveries. No real-device alert has been sent by automated verification. Provider delivery was enabled on 20 December 2026, with one active delivery cron job. Deploy updates to `supabase/functions/activity-push` with JWT gateway verification disabled; the handler itself accepts only the service-role bearer credential or a validated private webhook secret. It accepts no user-specified recipient or message payload.

A random Supabase Vault secret `activity_push_delivery_secret` has been generated server-side, and `activity_push_enabled` is verified as `true`. No copy of the dispatch secret is required in the client or Edge environment: the worker verifies the request value using a service-only RPC. Setting `activity_push_enabled` to `false` pauses automatic dispatch.

A statement-level trigger requests one worker invocation for each notification fanout. `wannajoin-deliver-activity-push` runs every minute to drain remaining/retry work. The dispatch function returns immediately while disabled. A temporary network dispatch failure cannot roll back a posted comment. The worker only claims platforms with configured provider credentials, so Android and iOS can be activated independently.

## Physical-device acceptance test

Build 15 is available on both tester platforms: Android 1.0.14 (15) and iPhone TestFlight 1.0 (15), including Julie’s existing access. Physical checks are still pending. Install build 15 on both phones and use fresh activities/actions. In Profile → Notifications, save Companion, Walk and Workout on one phone, allow phone alerts, then background it. Create an activity matching any one chosen category on the other phone; verify one alert opens that activity. A category outside the selection should not alert. Like and join a fresh activity from the other account while its host’s phone is backgrounded; verify the two host alerts. Toggling the same like or rejoining is intentionally deduplicated.

Repeat Android → iPhone and iPhone → Android. Verify a shared comment and a host edit, including correct destinations and read state. Complete a meetup together, write its shared experience, and confirm the other participant receives one generic private approval alert. Its tap must open the full current text with Approve/Decline. Private drafts must remain invisible and quiet for uninvolved users. Decline first: the post must remain private, the author must see its declined status, and pending request alerts must clear. Edit the text as author, then verify a new request; an already-open older preview must reject a response and require another review. Approve the current version and verify publication only after everyone agrees, followed by normal public-post alerts.

With New posts off and the master switch on, a participant should still receive private approval requests but no public-post discovery alerts. Turn the master switch off, perform a new action, then turn it on: the suppressed action must not replay. Check mute/leave/block suppression and account-switch/sign-out behavior. Keep the existing meetup confirmation and disposable-account deletion tests. These are device acceptance checks; source, database and provider checks do not establish physical delivery.

## Official references checked

- [Capacitor 7 Push Notifications](https://capacitorjs.com/docs/v7/apis/push-notifications)
- [Firebase HTTP v1 delivery](https://firebase.google.com/docs/cloud-messaging/send/v1-api)
- [FCM validation-only requests](https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages/send)
- [Apple APNs authentication](https://developer.apple.com/documentation/usernotifications/establishing-a-token-based-connection-to-apns)
- [Apple notification requests](https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns)
- [Apple APNs response codes](https://developer.apple.com/documentation/usernotifications/handling-notification-responses-from-apns)
- [Supabase push notifications](https://supabase.com/docs/guides/functions/examples/push-notifications)

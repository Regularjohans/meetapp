# Activity comment notifications

The app has durable in-app notifications for joined activity participants. Native background alerts use FCM on Android and APNs on iOS. There are no private messages.

## Implemented and verified

- Native Capacitor Push Notifications plugin 7.0.7, iOS registration callbacks and entitlement, Android notification channel/icon, and activity deep links.
- The permission prompt is requested after joining/creating an activity, not on first launch. Already-authorized devices register on launch without another prompt.
- Device bindings are removed before sign-out. Switching accounts removes pending deliveries for the previous owner of that token.
- Private device table and leased delivery outbox, populated transactionally from each recipient notification. Ordinary clients cannot list device tokens or claim deliveries.
- Delivery rechecks read status, membership, mute preference, and blocks. Deleted comments/accounts cascade to their queued jobs. Temporary failures retry; expired/unregistered tokens are removed.
- Seven native/provider tests pass. The Edge Function passes Deno type checking.
- Live database rollback-only fixture passed for device privacy, notification fanout, account rebinding, read/mute/block/leave suppression, exclusive leases, retry completion and device unregistration. No fixture accounts, comments, tokens or deliveries persisted.
- Hosted migration: `20261220150840_activity_push_delivery.sql`, after comments migration `20261220150629`.

## Provider configuration still required

Provider setup is in progress. Apple Push Notifications is now enabled for `app.wannajoin.mobile`, and the new `WannaJoin_AppStore_Push` distribution profile was verified to contain the production `aps-environment` entitlement. The two GitHub profile secrets were updated. Background alerts have not been verified on physical phones. Source and database tests do not establish device delivery.

### Android

1. Enable Firebase on Google Cloud project `upheld-booking-518220-h3` and register Android package `app.meetapp.mobile`.
2. Save its `google-services.json` as GitHub repository secret `GOOGLE_SERVICES_JSON_BASE64` (base64-encoded file). The release workflow validates the package before building. For local builds, place the file at `android/app/google-services.json`.
3. Enable the Firebase Cloud Messaging API and create a service-account credential permitted to send FCM messages for this project.
4. Save the complete service-account JSON only as the Edge Function secret `FCM_SERVICE_ACCOUNT_JSON`. Never ship it in the app or put it in Git.

### iPhone

1. Done on 20 December 2026: Push Notifications enabled on Apple App ID `app.wannajoin.mobile` in team `25WN6K2H3T`.
2. Create or select an APNs key permitted for that app in production. The Sign in with Apple key alone does not establish push permission.
3. Done: generated `WannaJoin_AppStore_Push` with the existing distribution certificate and updated GitHub secrets `APPLE_PROVISIONING_PROFILE_BASE64` and `APPLE_PROVISIONING_PROFILE_NAME`. The release workflow checks for production `aps-environment` before archiving. [Provisioning run](https://github.com/Regularjohans/meetapp/actions/runs/50642510897) succeeded; the private API key was used only inside GitHub Actions.
4. Set Edge secrets `APNS_PRIVATE_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID=25WN6K2H3T`, `APNS_TOPIC=app.wannajoin.mobile`, `APNS_ENVIRONMENT=production`.
5. TestFlight and App Store builds use production APNs. Sandbox testing needs a development entitlement/profile and matching sandbox provider configuration.

## Worker activation

The `activity-push` worker is deployed (version 1); an unauthenticated POST was verified to return 401. Provider delivery is still disabled. Deploy updates to `supabase/functions/activity-push` with JWT gateway verification disabled; the handler itself accepts only the service-role bearer credential or a validated private webhook secret. It accepts no user-specified recipient or message payload.

Create a random secret of at least 32 characters as the Supabase Vault secret `activity_push_delivery_secret`. No copy is required in the client or Edge environment: the worker verifies the request value using a service-only RPC. After provider credentials are configured, create/update Vault secret `activity_push_enabled` to exactly `true`. Leave it absent or `false` while setup is incomplete.

A statement-level trigger requests one worker invocation for each comment fanout. `wannajoin-deliver-activity-push` runs every minute to drain remaining/retry work. The dispatch function returns immediately while disabled. A temporary network dispatch failure cannot roll back a posted comment. The worker only claims platforms with configured provider credentials, so Android and iOS can be activated independently.

## Physical-device acceptance test

Use new native builds with the updated plugin and configuration. Join one activity with two accounts, grant notifications, background one phone, and add a comment from the other. Verify the background alert, opening the right activity, unread state, self-comment exclusion, mute/leave suppression, and account-switch/sign-out behavior. Repeat Android → iPhone and iPhone → Android. Keep the existing meetup confirmation test.

## Official references checked

- [Capacitor 7 Push Notifications](https://capacitorjs.com/docs/v7/apis/push-notifications)
- [Firebase HTTP v1 delivery](https://firebase.google.com/docs/cloud-messaging/send/v1-api)
- [Apple APNs authentication](https://developer.apple.com/documentation/usernotifications/establishing-a-token-based-connection-to-apns)
- [Apple notification requests](https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns)
- [Supabase push notifications](https://supabase.com/docs/guides/functions/examples/push-notifications)

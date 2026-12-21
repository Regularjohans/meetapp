# Wanna Join? — agreed app setup

Confirmed with Johan, 20 December 2026. Keep these choices when continuing work; current build and store status live in `STORE_LAUNCH_GUIDE.md`.

## Purpose and audience

**Post activities you’re about to start, so people nearby can join if they want to.**

For adults 18+ looking for spontaneous activities nearby. Prioritize a simple, understandable app and getting the working concept released. Fix important issues before release; other improvements can follow in updates.

## Navigation and sign-in

- Three main tabs: **Activities**, **Posts**, **Meetups**. Profile stays at the top.
- Activities shows current listings to scroll through and join.
- Posts shows people’s experiences from their activities.
- Meetups shows the nearest upcoming meetup first, then later upcoming plans, with past meetups below in newest-first order.
- **Continue with Google** and **Continue with Apple** sign in or create the app account. No separate app email/password flow or mandatory profile-creation screen. Preserve the existing age/Terms consent.
- Google/Apple verifies the person signing in; Wanna Join automatically creates its own app identity to associate their activities, posts and participation. Deleting the Wanna Join account removes its app data, not the person's Google or Apple account.
- A normal app launch opens **Activities** for a signed-in user, or the Google/Apple sign-in screen for a signed-out user. A deliberate notification link opens its activity or post after sign-in. Profile setup and phone notification registration must not block opening the app.

## Activities and communication

- Anyone signed in can read and write activity comments, including people who have not joined.
- Keep communication in the activity’s shared comments. **No private messages.**
- New comments notify joined participants, respecting mute/block settings and excluding the author.
- Activities support likes independently of joining.
- A new like or join notifies the activity's host, excluding their own actions and respecting notification and block settings.
- Hosts can edit their activity text, location, date, time, categories and duration, including after creation or completion.
- Posting and editing have separate **Meetup time** and **Duration** controls. Meetup time is a time of day; duration is hours and minutes. Changing one preserves the other, and the end time is calculated automatically.
- Categories use a broad predefined list in a searchable dropdown. Activities can have multiple removable category pills, including activity types, group formats (Pair, One on one, 2 on 2), skill levels, cost (Free, Fee) and mood. No custom hashtags for now.
- Activities has the same searchable category filter. Multiple selected filters narrow the list to activities containing every selected category; text and day filters work together with them.
- Saved changes notify the distinct set of current participants, people who like the activity and people who have commented, respecting mute/block settings and excluding the editor. Unchanged saves do not create alerts.
- A meeting place can be a typed address/description, a manually chosen map pin, or both. Opening the picker never requests GPS; **Use my location** is an optional explicit action. Hosts can pan/zoom and choose a meeting point away from their current location. Preserve an existing pin until a replacement is confirmed; Cancel leaves it unchanged.
- Keep meetup confirmation. Preserve reporting, blocking, account deletion and the existing consent for publishing shared experiences.
- After confirming and completing a meetup, make **Share an experience** easy to find. Other confirmed participants receive a private request, read the full proposed post, then choose **Approve** or **Decline**. The shared post stays private unless everyone included approves. Editing a pending or declined draft resets consent and requests approval of the new text; approvals of an older preview cannot authorize edited text.
- On expanded posts, keep **Comment** visible. Anyone signed in can read and add post comments. Load the conversation when opened, without a separate screen or private messages.
- Authors have a small **⋯** menu with **Edit** and **Remove**, including while their post awaits approval. Remove uses a short confirmation and leaves the activity and meetup history intact. Keep Johan's existing Fiskesuppe post until he tests the new control himself.
- Editing a published post makes it private again and requests fresh approval from the included participants. Unchanged saves preserve approval; an older preview cannot approve revised text. Remove the “Mutual-consent reflection” label.

## Notification choices

- Keep one Notifications section in Profile with a master on/off switch, New activities and New posts switches. All default to on; native alerts still need the phone's permission.
- New-activity alerts can use the existing searchable category picker. No selected categories means all activities. Selecting several categories matches **any** of them (for example Companion, Walk or Workout); this is different from the Activities tab's narrowing filters.
- Notify about new public posts only after all participant approvals are complete. Private approval requests go only to the confirmed participants included in that shared experience, respecting the master switch, activity mute and blocks. Never notify uninvolved people about private drafts or put draft text in phone notifications.
- Keep likes, joins, comments and activity-change alerts. Respect the master switch, per-activity mute and blocks. Turning notifications back on does not send a backlog.
- No separate notifications navigation tab, private messages, frequency controls or extra onboarding.

## Keep it clean

- Keep the green/cream palette. List cards in Activities, Posts and Meetups are compact and expand on tap. Titles have stronger weight than dates, places and secondary text. Long text and secondary controls live inside the expanded card; deliberate notification targets and consent previews still reveal the relevant details.

- Avoid unnecessary navigation buttons, extra login steps and explanatory clutter.
- Do not add copy such as “visible to everyone signed in”; the user explicitly rejected it.
- Make routine implementation decisions within this agreed scope without repeatedly reopening settled choices.
- Do not launch in mainland China.

## App Store release

On 21 December, Johan requested **build 18** with **automatic release after Apple approval**. Keep mainland China excluded. Julie will make Apple's requested recording on a physical iPhone; complete that evidence and reviewer-access checks before submitting.

## Future billing discussion — not approved implementation

The current app is free and has no billing or subscriptions. A possible future plan is to use App Store / Google Play subscriptions linked to the user's app entitlement. This is a discussion only, not approval to implement payments. If introduced, provide **Manage subscription** and **Restore purchases**. Deleting the Wanna Join account does not itself cancel a store subscription; cancellation must be handled separately through the store.

## Reviewer access

The personal Google account remains private. On 21 December, Johan completed and the Google account page confirmed **wannajoinsupport@gmail.com** as a separate account. He wants this address for app support and reviewer access; its first Google sign-in to Wanna Join was verified on 21 December. The user authorized the dedicated account’s current password in both stores’ private reviewer fields. Google saved the updated instructions; read-only Apple checks confirmed the expected username and a populated password for both App Store and TestFlight. Fresh password login and the bundled support-address rollout remain pending. Never put passwords in project files or release notes. Keep reviewer-access administration separate from the ordinary Google/Apple app login flow.

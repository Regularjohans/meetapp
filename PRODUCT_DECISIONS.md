# Wanna Join? — agreed app setup

Confirmed with Johan, 20 December 2026. Keep these choices when continuing work; current build and store status live in `STORE_LAUNCH_GUIDE.md`.

## Purpose and audience

**Post activities you’re about to start, so people nearby can join if they want to.**

For adults 18+ looking for spontaneous activities nearby. Prioritize a simple, understandable app and getting the working concept released. Fix important issues before release; other improvements can follow in updates.

**First-use direction, 1 January 2027:** prioritize “There’s something here for me” and “I can make something happen today.” Browsing, joining and creating should connect naturally across companionship, fun, exercise, creativity and helping others. Do not make people identify as lonely or choose a personal problem before browsing. If a suitable plan is missing, Create should preserve their selected activity/search and day or flexible window; the plan stays editable and nothing is posted automatically. Keep the invitation positive and starter ideas varied. Early Oslo supply can come from Johan, a few dependable hosts and ordinary users together; this is a launch approach, not a new host-management feature.

**Plan-first confidence, 1 January 2027:** lead with the activity and its practical details, then who is hosting and going. Doing things with people you have not met before in public places is a core part of Wanna Join. Coming alone and meeting new friends should feel natural in the design and tone. Keep information simple and guide remaining questions to the existing shared comments. This sets the presentation priority; it does not add mandatory introductions, extra onboarding or a new venue restriction.

**Finding the group, 1 January 2027:** Johan confirmed that a clear meeting point and the activity's comments are sufficient. People can coordinate the rest together; do not add another arrival or introduction workflow.

## Navigation and sign-in

- Three main tabs: **Activities**, **Meetups**, **Posts**. Profile stays at the top.
- **Calendar (approved 31 December 2026):** a separate button beside Profile opens a simple monthly calendar with category-colored activity tiles. Keep the three bottom tabs and the existing Meetups list. Hosted and joined plans appear automatically from existing app records, including past plans; joining does not write to the phone's calendar. Flexible multi-day windows remain explicitly flexible rather than being assigned an invented meetup date. Use the subtitle **All your activities, in one place**. No Today shortcut button; prioritize readable dates and touch targets on small screens, with full activity titles in the selected-day list.
- Activities shows current listings to scroll through and join.
- Posts shows people’s experiences from their activities.
- Meetups shows the nearest upcoming meetup first, then later upcoming plans, then unread updates and past meetups. Past meetups remain newest-first.
- The feed-join popup confirms success and offers **Comment on activity** and **Done**. Do not put a device-calendar export button in that popup. Keep the activity summary short, with time and place on separate lines. Popups must have an accessible name and manage keyboard focus.
- **Continue with Google** and **Continue with Apple** sign in or create the app account. No separate app email/password flow or mandatory profile-creation screen. Preserve the existing age/Terms consent.
- Google/Apple verifies the person signing in; Wanna Join automatically creates its own app identity to associate their activities, posts and participation. Deleting the Wanna Join account removes its app data, not the person's Google or Apple account.
- A normal app launch opens **Activities** for a signed-in user, or the Google/Apple sign-in screen for a signed-out user. A deliberate notification link opens its activity or post after sign-in. Profile setup and phone notification registration must not block opening the app.

## Activities and communication

- Anyone signed in can read and write activity comments, including people who have not joined.
- **Simple descriptions and questions, 1 January 2027 (Web PWA):** retain one optional description box with a prompt for what the plan involves, anything to bring and any cost. Help requests instead prompt for the help needed, approximate duration and anything to bring. Before joining, label the existing shared-comment action **Ask a question** and focus the composer directly; preserve this intent through sign-in. Hosts and participants keep **Comment**. Asking never joins the activity or creates a private conversation.
- Keep communication in the activity’s shared comments. **No private messages.**
- **Comments belong to the plan, approved 1 January 2027 (Web PWA):** make the existing conversation obvious for hosts and participants. Upcoming Meetups and joined/hosted Activities have one visible **Comments — Plan together here** row even when their details are collapsed. Open the same shared conversation directly, retain the activity title while reading, and provide a way back to its details. Keep **Ask a question** for people who have not joined. Unread comment badges count comments only, separately from other updates; only acknowledge comments when the latest message is visible above navigation. Preserve drafts and the existing reply/send flow. No new chat system, mandatory comment, backend notification scheme or per-card thread fetching.
- New comments notify joined participants, respecting mute/block settings and excluding the author.
- Activities support likes independently of joining.
- A new like or join notifies the activity's host, excluding their own actions and respecting notification and block settings.
- Hosts can edit their activity text, location, date, time, categories and duration, including after creation or completion.
- Posting and editing have separate **Meetup time** and **Duration** controls. Meetup time is a time of day; duration is hours and minutes. Changing one preserves the other, and the end time is calculated automatically.
- Categories use a broad predefined list in a searchable dropdown. Activities can have multiple removable category pills, including activity types, group formats (Pair, One on one, 2 on 2), skill levels, cost (Free, Fee) and mood. No custom hashtags for now.
- **Activity dictionary expanded 1 January 2027 (Web PWA):** include discoverable activities from Bruce's public categories and relevant ClassPass/Meetup activities, with alternate names and Norwegian/Swedish search terms. Keep the persisted 319-category catalog and its ordering unchanged; additional suggestions use the already-supported custom-tag storage path. Preserve historical tag casing and existing filter semantics. Sources and coverage are recorded in `ACTIVITY_DICTIONARY_SOURCES.md`. Category names do not imply partner bookings or affiliation. This expansion does not approve the separate discovery-layout preview or native replacement builds.
- **Discovery updated 1 January 2027 (Web PWA):** show search above one manually swipeable row containing the complete main-category set. Remove More and the four pinned shortcuts; keep All within reach as the activity-type reset. Tapping a category adds it; tapping again removes it. Checked pills and the existing removable selection summary make choices clear even after scrolling. Typing in **What do you feel like doing?** offers up to eight matching dictionary pills, including existing aliases; choosing one adds it to the current filters and clears the query for another choice. Selected pills remain removable, duplicates are excluded, and ordinary free-text search still works. Keep the full searchable activity dictionary in Filters. Activity interests/types match **any** selected type; explicitly selected cost, level, people, mood and request-intent modifiers must **all** match. All resets interests and activity-type categories while preserving modifiers, text, date, location and Saved; Clear filters remains the full reset. Games + Music shows either; Outdoors + Free shows only matching outdoor plans tagged Free. Cards retain category colors, emphasize the title, show host and capacity while collapsed, and display only actual Free/Fee tags without invented price labels.
- **Help requests approved 1 January 2027 (Web PWA):** relevant help/care categories reveal an explicit choice between **Looking for help** and **People to join**, defaulting to an ordinary activity. Only the explicit choice creates a request. Persist it as the readable **Looking for help** tag using the existing custom-tag contract; keep the 319 canonical tags, database and submitted clients unchanged. A request uses **I can help**, **You’re helping**, **Cancel my help**, requester wording and helper counts excluding the requester. Joining still immediately creates ordinary participation; no approval stage, private messages or completed-help claim. Helpers appear automatically in Meetups and Calendar, with existing shared comments. The intent consumes one of the 12 stored category slots; never silently discard a selected category. Editing and repeating a plan preserve its intent; turning the choice off removes only that marker.
- Saved changes notify the distinct set of current participants, people who like the activity and people who have commented, respecting mute/block settings and excluding the editor. Unchanged saves do not create alerts.
- A meeting place can be a typed address/description, a manually chosen map pin, or both. Opening the picker never requests GPS; **Use my location** is an optional explicit action. Hosts can pan/zoom and choose a meeting point away from their current location. Preserve an existing pin until a replacement is confirmed; Cancel leaves it unchanged.
- Keep meetup confirmation. Preserve reporting, blocking, account deletion and the existing consent for publishing shared experiences.
- **Posts (updated 26 December 2026):** No mutual-approval step. Anyone who joined or hosted an activity can share their own individual experience immediately (one post per author per activity, no completion or GPS check required). Each post shows only the author's own name (never other participants' names), and the author's text is the card headline with `Author · Activity · City · Date` underneath.
- On expanded posts, keep **Comment** visible. Anyone signed in can read and add post comments. Load the conversation when opened, without a separate screen or private messages.
- Authors can **Edit** or **Delete** their post anytime. Editing keeps the post published immediately (and rejects stale concurrent edits). Delete uses a short confirmation and leaves the activity and meetup history intact.

## Notification choices

- Keep one Notifications section in Profile with a master on/off switch, New activities and New posts switches. All default to on; native alerts still need the phone's permission.
- New-activity alerts can use the existing searchable category picker. No selected categories means all activities. Selecting several categories matches **any** of them (for example Companion, Walk or Workout); this is different from the Activities tab's narrowing filters.
- Notify about new public posts immediately when published (respecting the master switch, new posts switch, activity mute and blocks). Legacy approval-request notifications are no longer sent for new posts.
- Keep likes, joins, comments and activity-change alerts. Respect the master switch, per-activity mute and blocks. Turning notifications back on does not send a backlog.
- No separate notifications navigation tab, private messages, frequency controls or extra onboarding.

## Keep it clean

- Keep the green/cream palette. List cards in Activities, Posts and Meetups are compact and expand on tap. Titles have stronger weight than dates, places and secondary text. Long text and secondary controls live inside the expanded card; deliberate notification targets and consent previews still reveal the relevant details.

- Avoid unnecessary navigation buttons, extra login steps and explanatory clutter.
- **Web cleanup approved 31 December 2026:** remove the **Meetup details & safety** disclosure entirely, without replacing it with another accordion. Keep participant reporting beside the existing participant display; keep confirmation and Refresh meetup together. A short one-time/private-location hint links to the existing detailed privacy explanation. Reporting a safety issue does not end the meetup unless the user selects that option. Open hosted meetups have one Cancel activity action, not a second Delete button. Invitation sharing is **Share invite**; device export is **Add to phone calendar**. Keep only the visible activity Report / Block entry, not a duplicate in its options menu. Profile Hosted/Joined/Posts counts are informational; retain My meetups navigation. These are website changes for the first post-launch mobile update, not replacement store builds.
- Do not add copy such as “visible to everyone signed in”; the user explicitly rejected it.
- Make routine implementation decisions within this agreed scope without repeatedly reopening settled choices.
- Do not launch in mainland China.

## Store launch priority — reconfirmed 31 December 2026

Preserve the submitted **Android 23 / iOS 24** builds and existing review/testing process. Keep optional Calendar, popup and other UX polish on the Web PWA until the first normal app update after launch; do not rebuild or restart review to include these changes. This direction applies to both Codex and Antigravity. Actual observed release blockers take priority, with native release work following Johan's authorization. Apple automatic release after approval and the mainland-China exclusion remain as recorded in `STORE_LAUNCH_GUIDE.md`; that guide contains the dated review evidence and supersedes historical build-18 instructions. No scheduled monitoring.

## Future billing discussion — not approved implementation

The current app is free and has no billing or subscriptions. A possible future plan is to use App Store / Google Play subscriptions linked to the user's app entitlement. This is a discussion only, not approval to implement payments. If introduced, provide **Manage subscription** and **Restore purchases**. Deleting the Wanna Join account does not itself cancel a store subscription; cancellation must be handled separately through the store.

## Reviewer access

The personal Google account remains private. On 21 December, Johan completed and the Google account page confirmed **wannajoinsupport@gmail.com** as a separate account. He wants this address for app support and reviewer access; its first Google sign-in to Wanna Join was verified on 21 December. The user authorized the dedicated account’s current password in both stores’ private reviewer fields. Google saved the updated instructions; read-only Apple checks confirmed the expected username and a populated password for both App Store and TestFlight. Fresh password login and the bundled support-address rollout remain pending. Never put passwords in project files or release notes. Keep reviewer-access administration separate from the ordinary Google/Apple app login flow.

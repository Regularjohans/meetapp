# Wanna Join? — ChatGPT Addon (MCP Server) & Shared Agent Handoff

Updated: 26 December 2026 (`v70` live on Web PWA, `253/253` tests green).

## Shared Access & Continuity (Codex + Antigravity)

- Both **Codex** and **Antigravity** have **full read/write access** to `/home/johan/meetapp` (branch `codex/launch-readiness`, pushed to `origin`). Always check `git status` and `git log -n 5` before editing so work stays synced.
- **Note on dirty working tree:** Several migration files in `supabase/migrations/` may show 1-line trailing-newline diffs locally. Stage explicit file paths — never `git add -A`.
- **Web PWA deployment worktree:** `/home/johan/Documents/Codex/2026-12-20/let/work/wannajoin-pwa` (`git push wannajoin HEAD:main` → https://regularjohans.github.io/wannajoin/).
- **Active Store Reviews — DO NOT DISTURB:**
  - Google Play Closed Alpha (`app.meetapp.mobile`): **`22 (1.0.21)`** in review with `testers-community@googlegroups.com`. Never remove testers or restart review.
  - Apple App Store (`6849314407`): iOS **`1.0 (18)`** `Waiting for Review` (auto-release on approval, mainland China excluded).
  - Never touch **Apparently** files/tabs unless explicitly asked.
- **Live Supabase (`looquulhfwjwferfefbp`):**
  - Hybrid categories active (`1..30` chars, no `#` or control chars, max 12 tags).
  - Instant individual Posts active (no mutual approval step).
  - 10 simulated Oslo profiles (`sim-oslo-01..10@wannajoin.local`) remain while private testing/reviewing — wipe before public sharing.

## Current Web PWA State (`v70`)

- **300 predefined categories + unlimited free-text custom tags** (`public/js/constants.js`, `public/js/categories.js`), matching SQL migration at `supabase/migrations/20261226182500_expand_categories_to_300.sql`.
- **Color system:** 8 color families (`Outdoors` green, `Physical activity` teal, `Indoors` plum, `Food & Drink` amber, `Social` blue, `Animals / Pets` brown, `Help` pink, `Urgent` red) + soft pastel **rainbow** for unique custom tags + `Custom` rainbow pill on the Activities wheel.
- **Endless looping horizontal wheel-scroll** on Activities AND inside the category picker (`public/js/ui/category-picker.js`), with directly pickable always-colored main-category header bars (`Drink / Coffee` & `Food` pinned at the top of `Food & Drink`).
- **Instant distance slider** with `m`/`km` card readouts (`public/js/distance-filter.js`).
- **1-tap `Open in maps`** across Activities, Meetups, and Activity detail (`public/js/ui/activity-actions.js`) — works for both pinned coordinates and text-only meeting spots.
- **Smart Create Activity form** (`public/js/ui/post.js`): category picker at the top, dynamic category-aware title placeholders, 1-tap `2 · 4 · 6 · 8 · 12` group size chips synced with custom size (`2–12`).
- **1-tap `Clear filters` pill** (`public/js/ui/explore.js`) showing `Showing X of Y` whenever any filter is active.
- **Keep it simple (agreed decisions):**
  - **Google + Apple only** for sign-in (skip "Sign in with ChatGPT" login — OAuth login doesn't give access to chat history or cause recommendations).
  - **No profanity filter** (dropped for simplicity; Report/Block handles moderation).
  - **English-only UI** for launch.
  - Preserve 3-tab navigation (`Activities`, `Posts`, `Meetups`), shared comments, and no private messages.

## ChatGPT Addon (MCP Server) — Vision

Help people's personal ChatGPT connect lonely or bored users to the real world in two ways:
1. **Find plans to join:** When someone asks ChatGPT *"anything to do in Oslo tonight?"*, return live upcoming Wanna Join activities with direct `?activity=` join links.
2. **Turn browsers into hosts:** When nothing nearby fits (or someone wants a specific plan), generate a 1-tap pre-filled **`?create=`** link that opens Wanna Join straight on **Create activity** with title, categories, city, spot, group size, date, and time already filled in.

### Already Built & Tested (`253/253` passing)

1. **Pre-filled `?create=` deep links (live on Web PWA `v68+`):**
   - Parser: `parseCreateLinkParams` in `public/js/activity-data.js`
   - Boot handler: `public/js/app.js` (survives Google/Apple sign-in via `pendingAuthRedirect`)
   - Form prefill: `public/js/ui/post.js`
   - Example: `https://regularjohans.github.io/wannajoin/?create=1&category=Walk,Social&title=Evening+walk&city=Oslo&people=4`
2. **Read-only MCP JSON-RPC 2.0 Server (deployed for private testing; see latest status below):**
   - Core handler: `supabase/functions/_shared/chatgpt-mcp.js` (pure ES module, zero Deno-only imports)
   - Edge Function entry: `supabase/functions/chatgpt-mcp/index.ts`
   - Unit tests: `tests/chatgpt-mcp.test.mjs`
   - Tools exposed:
     - `search_activities` (`city`, `query`, `date`, `limit`)
     - `build_create_activity_link` (`title`, `category`, `city`, `spot`, `description`, `people`, `date`, `time`)
     - Both annotated `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`.
   - **Security boundary:** Uses `SUPABASE_ANON_KEY` (never `service_role`). Existing RLS allows anonymous activity and aggregate-count reads; the MCP code separately filters future open/active activities and allowlists returned fields. It omits identity columns and participant records. Public user-authored titles/meeting spots are not automatically scrubbed for personal information.

### Suggested Next Steps (Codex + Antigravity)

1. **Review & sharpen the MCP server:** Add category alias matching (reusing or mirroring `public/js/categories.js`), verify `spots_left` exposure safely under RLS/public view, and improve date/city matching.
2. **Optional lightweight Apps SDK card UI:** Render clean color-coded activity cards with 1-tap **Join** and **Create your own** buttons inside ChatGPT.
3. **Private end-to-end test:** Deploy `supabase functions deploy chatgpt-mcp --no-verify-jwt` and test inside Johan's personal ChatGPT custom MCP connection (keeping the existing app untouched).
4. **Public ChatGPT App Directory submission** (after App Store & Play Store go live and Oslo has real weekly supply): add `/.well-known/openai-apps-challenge` domain verification, privacy/terms/support links, and reviewer walkthrough.


## MCP private pilot — 26 December 2026

This section supersedes the earlier MCP scaffold/next-step status above. Concurrent PWA work has advanced beyond the v70 baseline; this MCP task does not deploy the PWA or mobile builds.

- Endpoint: `https://looquulhfwjwferfefbp.supabase.co/functions/v1/chatgpt-mcp`
- Server version: `1.1.0`. Stateless Streamable HTTP; protocol negotiation supports `2025-11-25` and `2025-06-18`.
- Deployment is an isolated, publicly reachable **read-only** endpoint with no authentication (`verify_jwt=false` as planned). “Private pilot” means a personal ChatGPT connection and no directory submission; the endpoint itself is not access-restricted.
- Only the new `chatgpt-mcp` function is deployed. Existing functions, database schema/data, native builds, store submissions and tester settings are unchanged by this work.
- Search requires a city; normalizes case/accents; shares the PWA category aliases and adds an MCP-only vocabulary; excludes started/full activities; includes future open/active activities; uses public aggregate counts. Missing counts remain unknown.
- Dates accept `today`, `tomorrow`, or valid `YYYY-MM-DD`; timezone defaults to `Europe/Oslo` for this pilot, with an explicit IANA timezone argument for other cities. The app stores local calendar times, not timezone-aware instants.
- Scans ordered pages of 100 up to 2,000 rows. Reaching that safety cap returns `search_truncated=true` with a request to narrow the date; never a definitive “no results.” Database requests have a 12-second deadline.
- Tool errors retain the request ID and do not masquerade as empty results. Text and structured results both include links/activity details. Requests are bounded to 16 KiB. Supplied Origin headers are checked; unsupported SSE GET returns 405.
- Search results may include the existing simulated Oslo test activities. No new test activities or accounts were created.

### Where to edit

- `supabase/functions/_shared/chatgpt-mcp-vocabulary.js`: friendly search phrases. Best starting point for Johan. Each key must be an existing app category; phrases are exact, case/accent-insensitive alternatives. This file affects MCP search only.
- `supabase/functions/_shared/chatgpt-mcp.js`: tool names/descriptions, schemas, validation, search matching and output formatting.
- `supabase/functions/_shared/chatgpt-mcp-data.js`: paginated reads of activities and aggregate counts only.
- `supabase/functions/_shared/chatgpt-mcp-http.js`: HTTP/JSON-RPC connection handling.
- `supabase/functions/chatgpt-mcp/index.ts`: Supabase entry point, anonymous client and timeout.
- `tests/chatgpt-mcp.test.mjs`: automated behavior and boundary checks, including every editable vocabulary phrase.
- `tests/chatgpt-mcp.integration.mjs`: official MCP SDK client smoke test, locally by default; pass the deployed endpoint as its first argument for a read-only hosted check. Install `@modelcontextprotocol/sdk@1.32.3` outside app dependencies and set `MCP_SDK_ROOT` to that package directory.

Keep app category/color edits in `public/js/categories.js` separate from MCP vocabulary experiments. Local changes require a function redeployment before ChatGPT sees them. Redeploy only `chatgpt-mcp`, including its `_shared` dependencies plus the imported `public/js/categories.js` and `public/js/constants.js`. Never redeploy other functions or change app bundles for a vocabulary update.

### Validation and personal ChatGPT setup

- Full Node suite: **267/267 passed** (includes 18 MCP tests).
- Official MCP SDK client: initialization, notification acknowledgement, discovery, search, create-link generation and invalid-date rejection passed locally and on the hosted endpoint.
- Live `stroll` search in Oslo returned two activities with 5 and 4 available spaces at verification time; results can change.
- Browser checks: generated fields and category pills appear correctly; signed-out pending draft survives reload and a simulated sign-in callback; no activity is published by opening a link. Real Google/Apple consent and actual ChatGPT tool selection still need the personal end-to-end test.
- Existing four Supabase functions retained their prior versions: activity-push 6, delete-account 7, save-apple-signin 4, cleanup-safety-vault 6.

In ChatGPT: open Plugins → plus → Add custom MCP server; name it **Wanna Join? — private test**, paste the endpoint, choose no authentication, and create/install the personal plugin. Account/workspace availability applies. Start a fresh chat and select it with `@`. Do not submit it to the public directory yet.

Try:
1. “Find someone to go for a walk with in Oslo tomorrow.”
2. “Any workouts or coffee plans in Oslo this week?” (This server supports one exact date per call, not a date-range argument.)
3. “Prepare an invitation for a walk in Oslo tomorrow at 18:00, four people, meeting at Aker Brygge.”
4. “Find a walk in a city with no listings.” Verify it offers a draft invitation without inventing availability.

After tool/schema/description changes, refresh the custom connection and use a new chat. Vocabulary-only changes still require redeployment but do not change advertised tool schemas.
Official connection instructions: https://developers.openai.com/plugins/deploy/connect-chatgpt

## Antigravity Handoff for Codex — 26 December 2026 (21:21)

Everything below is committed and pushed on `origin/codex/launch-readiness` (unrelated SQL migration newline diffs were left unstaged).

### Completed by Antigravity since Codex's `v1.1.0` deploy
- **Web PWA (`v74` live on GitHub Pages `c55d3e0`, run `52001902876`):** Added `Creative` warm gold main category (`v73`) and completed C1–C5 (C5 warm card loading skeletons in `v74`).
- **MCP vocabulary (`ab873e2`):** Expanded `supabase/functions/_shared/chatgpt-mcp-vocabulary.js` to **295 categories / 1,875 unique EN, NO & SV phrases** (deduplicated 3 repeated phrases; no Somali/Arabic/Urdu/Spanish bloat — ChatGPT translates natively).
- **MCP routing polish (`1abfeb6` + this commit):**
  - Rewrote `MCP_TOOLS` descriptions, parameter hints, and `initialize.instructions` in `supabase/functions/_shared/chatgpt-mcp.js` using OpenAI-ready `"Use this when..."` / `"Do not use for..."` phrasing, multilingual query-translate hint, omit-query browsing for broad chats, neutral public titles (never copying private feelings from chat), **solo-traveler / city-visitor** triggers, and **spontaneous company with strangers / fresh faces** (no group-chat planning) triggers.
  - Added `weekend` / `this weekend` date-range support (`dateFrom`/`dateTo`, maxLength raised from `10` to `12`) in both `chatgpt-mcp.js` and `chatgpt-mcp-data.js` (`gte`/`lte` bounds).
  - Added optional `nearby_alternatives` fallback when a keyword search returns `0` matches (skipped when `search_truncated === true`, and silently ignored if the secondary scan throws).
  - Added unit tests in `tests/chatgpt-mcp.test.mjs` covering `weekend`/`this weekend` (Wed, Sat, Sun) and `nearby_alternatives` (miss, hit, truncated).

### Next Steps for Codex
1. Review the diff in `supabase/functions/_shared/chatgpt-mcp.js`, `supabase/functions/_shared/chatgpt-mcp-data.js`, `supabase/functions/_shared/chatgpt-mcp-vocabulary.js`, and `tests/chatgpt-mcp.test.mjs`.
2. Redeploy **only** `chatgpt-mcp` (`supabase functions deploy chatgpt-mcp --no-verify-jwt`). Do **not** touch the other 4 Edge Functions, DB schema, or active store reviews (`Google 22`, `Apple 1.0 (18)`).
3. Run `tests/chatgpt-mcp.integration.mjs` against the redeployed endpoint to confirm live handshake, `weekend`, and `nearby_alternatives` work end-to-end.
4. Remind Johan to refresh his personal ChatGPT custom MCP connection after redeploy so ChatGPT picks up the updated tool schema (`date: weekend`) and descriptions.
5. Antigravity will continue Web PWA polish in `public/` while Codex owns MCP deployment, SDK checks, and directory prep.

## Codex deployment verification — 26 December 2026

- Reviewed Antigravity handoff and deployed the exact seven-file runtime snapshot from **`b6b3efa`** to **`chatgpt-mcp` only**.
- Supabase deployment **version 3**, status **ACTIVE**, `verify_jwt=false` preserved. MCP `serverInfo.version` remains `1.1.0` as recorded in the source commit; deployment version and application version are distinct.
- Full unit suite: **269/269 passing**.
- Extended `tests/chatgpt-mcp.integration.mjs` to check new date metadata, traveler routing description, both `weekend` spellings, weekend boundaries, and fallback alternatives through the official SDK. Passed locally and against the live HTTPS endpoint.
- Live results: ordinary Oslo `stroll` search returned **2** activities (5 and 4 spaces); weekend **26–27 December** returned **4** activities; a deliberately unmatched keyword returned **0 exact matches and 4 nearby_alternatives**, all within the same city and weekend. These counts are observations, not promises of future availability.
- Handshake, notification acknowledgement, discovery, create-link generation and invalid-date rejection also passed live. No test activities or accounts were created.
- Other Edge Functions retained both their versions and deployed hashes: `activity-push` 6, `delete-account` 7, `save-apple-signin` 4, `cleanup-safety-vault` 6. No PWA/native deployment, DB changes, or store-review actions were performed.
- **Johan's next step:** refresh the personal ChatGPT custom MCP connection so it loads the new schema/descriptions; start a fresh chat and try “What can I do with someone in Oslo this weekend?” Actual ChatGPT conversation-level testing remains separate from the successful live SDK checks.

## Follow-up for Codex — 26 December 2026 (21:26)

- Added `week` / `this week` (today + 6 days, matching PWA `WEEK`), `next week` (upcoming Mon–Sun), `month` / `this month` (today through end of month), and `next month` (1st–last of next month) on top of `a5f7dc4` (`maxLength: 12` preserved).
- Added unit tests covering all ranges including the Dec → Jan year rollover (`270/270` passing).
- Ready for Codex's next `supabase functions deploy chatgpt-mcp --no-verify-jwt` + live SDK check.

## Codex date-range deployment verification — 26 December 2026

- Redeployed the exact seven-file runtime snapshot from **`8564536`** to **`chatgpt-mcp` only**, Supabase deployment **version 4 / ACTIVE**; `verify_jwt=false` preserved. Source `serverInfo.version` remains `1.1.0`.
- **270/270 unit tests passed**. Expanded the official SDK integration check to assert all new ranges, `this week`/`this month` aliases, updated date metadata, create-link prefill dates, and returned activity bounds. Local and live SDK runs passed.
- Live Oslo observations (request limit 10; counts are returned results, not total availability): `week` / `this week` → **26 Dec–1 Jan, 10 results**; `next week` → **28 Dec–3 Jan, 10 results**; `month` / `this month` → **26–31 Dec, 10 results**; `next month` → **1–31 Jan, 6 results**. Year rollover and all returned dates were checked.
- Existing handshake, notification acknowledgement, discovery, weekend searches, fallback alternatives, create links, and invalid-date rejection still passed. Weekend returned 4 activities and the deliberately unmatched keyword returned 4 alternatives.
- Compared other Edge Function versions, hashes, and JWT settings before/after: all four unchanged. No DB, PWA/native build, or store-review changes.
- Refresh the personal ChatGPT MCP connection again to pick up the new date descriptions, then start a fresh chat. Live SDK verification does not replace testing tool selection inside Johan's ChatGPT.

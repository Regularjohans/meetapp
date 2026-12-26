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
2. **Read-only MCP JSON-RPC 2.0 Server (local, NOT yet deployed to live Supabase):**
   - Core handler: `supabase/functions/_shared/chatgpt-mcp.js` (pure ES module, zero Deno-only imports)
   - Edge Function entry: `supabase/functions/chatgpt-mcp/index.ts`
   - Unit tests: `tests/chatgpt-mcp.test.mjs`
   - Tools exposed:
     - `search_activities` (`city`, `query`, `date`, `limit`)
     - `build_create_activity_link` (`title`, `category`, `city`, `spot`, `description`, `people`, `date`, `time`)
     - Both annotated `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`.
   - **Security boundary:** Strictly uses `SUPABASE_ANON_KEY` (never `service_role`), relies on RLS, returns ONLY public open upcoming activities, and strips `creator_id` and all PII.

### Suggested Next Steps (Codex + Antigravity)

1. **Review & sharpen the MCP server:** Add category alias matching (reusing or mirroring `public/js/categories.js`), verify `spots_left` exposure safely under RLS/public view, and improve date/city matching.
2. **Optional lightweight Apps SDK card UI:** Render clean color-coded activity cards with 1-tap **Join** and **Create your own** buttons inside ChatGPT.
3. **Private end-to-end test:** Deploy `supabase functions deploy chatgpt-mcp --no-verify-jwt` and test inside Johan's personal ChatGPT custom MCP connection (keeping the existing app untouched).
4. **Public ChatGPT App Directory submission** (after App Store & Play Store go live and Oslo has real weekly supply): add `/.well-known/openai-apps-challenge` domain verification, privacy/terms/support links, and reviewer walkthrough.

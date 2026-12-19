# Wanna Join?

A calm, minimalist, mobile-first Progressive Web App (PWA) for real-world human meetups.

## Core Philosophy

- **Simple & zero-judgment**: No profile photos and no gender fields. Profiles hold only `display_name`, `home_city`, and `completed_count`.
- **Activity-first & time-boxed**: Browse and join concrete plans across 7 categories (`Walk`, `Phone Call`, `Sport`, `Music`, `Humane Help`, `Drink / Coffee`, `Other`). `"Phone Call"` works across cities and skips GPS/camera check-in.
- **Mutual Safety Handshake**: In-person activities require both participants to lock live GPS and take a live photo of the person they are meeting. Check-in photos go **only** to the private `safety-vault` bucket (auto-deleted after 48h unless flagged) and are never shown publicly.
- **Humans Out There**: Public reflections and optional snapshots live separately from the safety vault and only publish once mutual consent is recorded.

---

## Run Locally on Port 8081

No build step is required. Serve `public/` on port `8081` (to avoid collisions with ports 3000/5000/5173):

```bash
python3 -m http.server 8081 --directory public
```

Or with Node:

```bash
npx serve public -l 8081
```

Then open [http://localhost:8081](http://localhost:8081).

### Automatic Demo Mode

This checkout is configured for the live Supabase backend. When `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `public/config.js` are empty, Wanna Join? runs in **Demo Mode** (persisted in `localStorage`) with:
- 6 seeded activities across Oslo, Stockholm, Bergen, and cross-city Phone Call
- A working **Test Safety Check-In** flow (supports live browser GPS/camera plus Demo Mode simulated fallbacks and simulated partner check-in/consent)
- A subtle **Demo Mode** badge in the top bar

---

## Connect to Supabase (Live Mode)

1. **Create a Supabase project** at [supabase.com](https://supabase.com).
2. **Run the schema**: Open the **SQL Editor** in your Supabase dashboard, paste the contents of `supabase/schema.sql`, and run it. This creates:
   - `profiles`, `activities`, `participants`, `safety_flags`, `public_moments`
   - `activity_participant_counts` view, `complete_activity()` RPC, and mutual-consent trigger
   - Strict Row Level Security (RLS) policies on every table
   - Storage buckets `safety-vault` (private, insert-only) and `public-moments` (public) with RLS policies
3. **Verify buckets**: In **Storage**, confirm `safety-vault` is **Private** and `public-moments` is **Public** (created automatically by `schema.sql`, or create them manually with those exact IDs).
4. **Configure Auth Redirect URL**: In **Authentication → URL Configuration**, add `http://localhost:8081` (and your production URL) to **Redirect URLs** for Email Magic Link sign-in.
5. **Paste credentials into `public/config.js`**:

```js
export const SUPABASE_URL = 'https://your-project-ref.supabase.co';
export const SUPABASE_ANON_KEY = 'your-anon-public-key';
```

Reload the app — the header badge will switch to **Live**.

---

## Mobile App Store & Play Store Builds (Capacitor)

Wanna Join? is wrapped with **Capacitor** for iOS (`app.wannajoin.mobile`) and Android (`app.meetapp.mobile`, the existing Play Store application ID).

```bash
npm run cap:sync      # Sync public/ web assets and native plugins into ios/ and android/
npm run cap:android   # Sync and open Android Studio
npm run cap:ios       # Sync and open Xcode (macOS)
```

See [STORE_LAUNCH_GUIDE.md](./STORE_LAUNCH_GUIDE.md) for Supabase Edge Function deployment, upload keystore/signing setup, GitHub Actions release workflows, and App Store Connect / Play Console checklists.

---

## Project Structure

```text
├── package.json
├── README.md
├── public/
│   ├── index.html
│   ├── styles.css
│   ├── config.js
│   ├── manifest.json
│   ├── sw.js
│   ├── icons/
│   │   ├── icon.svg
│   │   ├── icon-192.png
│   │   └── icon-512.png
│   └── js/
│       ├── app.js
│       ├── constants.js
│       ├── safety.js
│       ├── store.js
│       ├── demo-store.js
│       ├── live-store.js
│       └── ui/
│           ├── explore.js
│           ├── post.js
│           ├── active.js
│           ├── feed.js
│           └── me.js
└── supabase/
    └── schema.sql
```


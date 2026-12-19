# CINOVA

A responsive, cinematic movie-catalogue frontend with Supabase authentication and a private user watchlist. It includes a local preview catalogue so the interface can be explored before connecting Supabase.

## Files

- `index.html` — app structure and dialogs
- `styles.css` — responsive cinematic theme
- `app.js` — catalogue, search, filters, Supabase auth, watchlist and playback logic
- `supabase-schema.sql` — database tables, trigger, indexes and Row Level Security policies

## 1. Create the Supabase project

1. Create a project at https://supabase.com/dashboard.
2. Open **SQL Editor** → **New query**.
3. Paste all of `supabase-schema.sql` and run it.
4. Open **Project Settings → API** (or **Data API**) and copy the Project URL and anon/publishable key. Never put the `service_role` or secret key in browser code.

## 2. Connect the website

Open `app.js` and replace:

```js
const SUPABASE_URL = 'YOUR_SUPABASE_PROJECT_URL';
const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY';
```

with your project's URL and public anon/publishable key. Save the file. The frontend uses the Supabase JavaScript v2 CDN.

## 3. Add films you have rights to distribute

In Supabase **Table Editor → movies → Insert row**, add a record with:

- `title`, `description`, `year`, `runtime_minutes`, `genre`
- `poster_url`: an HTTPS image URL you are allowed to use
- `video_url`: an HTTPS video URL whose owner has authorized streaming on your site
- `published`: set to `true` when ready to appear in the public catalogue
- `featured`: optionally set to `true` for the hero feature

Use direct MP4/HLS URLs from a provider that permits embedding and streaming on your domain. If you use HLS (`.m3u8`), add an HLS-compatible player such as hls.js; the included native player is intended for browser-supported video formats such as MP4. Do not scrape or embed unauthorized copies of copyrighted movies.

The browser only reads published movie rows. It cannot add or edit catalogue entries because there are deliberately no public write policies on `movies`. Manage those rows in the Supabase dashboard or through a trusted server. Do not expose a service-role key in `app.js`.

## 4. Run locally

A simple static server is recommended (the Supabase auth redirect and browser security work best on localhost/HTTPS). From this folder run:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. You can also deploy the folder to Netlify, Vercel, Cloudflare Pages, or any static host. Add your deployed domain to **Authentication → URL Configuration → Redirect URLs** in Supabase.

## 5. Authentication settings

In Supabase **Authentication → URL Configuration**, set the Site URL to your local or deployed site and add the relevant redirect URLs. For production, enable email confirmation and configure an email provider. Test signup, confirmation, sign-in, sign-out and watchlist access before launch.

## Notes / current scope

- Demo cards are sample UI content, not a source of movie streams.
- Real catalogue data replaces the demo cards once published rows exist in Supabase.
- Users can create accounts and save/remove films from their own watchlist.
- Film playback is enabled only when a database row has an authorized `video_url`.
- This starter does not include subscriptions/payments, DRM, transcoding, an admin dashboard, or a content-delivery network. Those require separate services and server-side implementation.
- Keep Supabase Row Level Security enabled. Never use the service-role key in client-side code.

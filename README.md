# PromptCheck

PromptCheck compares two prompt versions against the same test cases. Demo mode runs in the browser without an account. Signed-in users can sync suites and run history to Supabase, and use the Netlify function for live Gemini comparisons.

## Local setup

```sh
npm install
npm run dev
```

Demo mode is available immediately. For sign-in locally, put `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`. For live function testing, use `netlify dev` after setting the server variables below in `.env`. Never use a `VITE_` prefix for server secrets.

## Supabase setup order

1. Create or select a Supabase project.
2. In the SQL editor, run [`supabase/schema.sql`](supabase/schema.sql). It creates the four owner protected data tables, the quota table, and the service role only quota RPC.
3. In Authentication → Providers, enable Google if Google sign-in is wanted. Add your Google OAuth client ID and secret. Google’s authorised redirect URI is `https://YOUR-PROJECT.supabase.co/auth/v1/callback`.
4. In Authentication → URL Configuration, set the Site URL to your app URL and add redirect URLs, such as `http://localhost:5173/**` and `https://YOUR-SITE.netlify.app/**`. OAuth returns to the URL without the hash; the app restores its hash route.
5. Copy the project URL and **Publishable key** from Project Settings → API Keys. The browser uses these as the build variables listed below.

## Netlify deployment

1. Push or connect this project directory in Netlify. Use the repository root containing `netlify.toml`; it specifies `npm run build`, `dist`, the functions directory, and Node 22.
2. In Manage → Keys and secrets, add the five server variables below. `SUPABASE_SECRET_KEY` is the Supabase Secret key (`sb_secret_...`); keep it server-only. Add `SUPABASE_PUBLISHABLE_KEY` only if you want auth verification to use the public key; when absent, the function uses the secret key. The legacy `SUPABASE_SERVICE_ROLE_KEY` is still accepted as a fallback.
3. Add the two `VITE_` build variables below. These are public browser settings. Trigger a new deploy after setting build variables.
4. Add `https://YOUR-SITE.netlify.app/` (and any custom domain) under Supabase Authentication → URL Configuration → Site URL and Redirect URLs. Keep the local URL too if needed.
5. Open the deployed site. Demo mode should work without sign-in. Check Settings for server configuration, then test authentication and cloud sync. A live comparison requires a signed-in account.

### Environment variables

**Netlify build variables (public):**

- `VITE_SUPABASE_URL` — Supabase project URL, e.g. `https://YOUR-PROJECT.supabase.co`.
- `VITE_SUPABASE_ANON_KEY` — put the public Publishable key (`sb_publishable_...`) from Supabase Project Settings → API Keys here. The env name stays for compatibility.

**Netlify function variables (server only):**

- `GEMINI_API_KEY` — Gemini API key.
- `GEMINI_MODEL` — model ID accepted by Gemini `generateContent`.
- `SUPABASE_URL` — same Supabase project URL.
- `SUPABASE_SECRET_KEY` — Supabase Secret key (`sb_secret_...`), required for the quota RPC. Never put it in a `VITE_` variable. Legacy `SUPABASE_SERVICE_ROLE_KEY` also works.
- `RATE_LIMIT_SALT` — random server only secret, for example output from `openssl rand -hex 32`.

Optional: `SUPABASE_PUBLISHABLE_KEY` can be set server-side for `/auth/v1/user` verification. If omitted, the runner uses the secret key for that call. `.env` and `.env.local` are gitignored; do not commit either file.

## Live runs and data notice

Live runs send both prompts and each enabled case input to Google Gemini. On Google’s free tier, Google may use that data to improve its products. Do not enter private or confidential information. The server verifies the Supabase bearer token before contacting Gemini and enforces an atomic daily quota of 20 per user. Live runs support up to 10 cases and 2,000 characters per prompt/input. Demo runs are labelled **Demo data** and do not contact a model.

## Troubleshooting

- **401 / session invalid:** sign in again. Confirm the browser’s Supabase URL and anon key match the project and the redirect URL is allowed.
- **503 / not configured:** check the five server variables in the Netlify function environment, then redeploy. Run `supabase/schema.sql` so the quota RPC exists.
- **CORS or function not found:** serve through Netlify or `netlify dev`; the browser calls the same-origin `/.netlify/functions` endpoints. No wildcard CORS is configured.
- **Redirect mismatch:** add the exact app origin/path pattern to Supabase Authentication → URL Configuration. For Google, also check the Supabase callback URI in Google Cloud Console.
- **Quota unavailable:** verify the Supabase Secret key and that `consume_promptcheck_quota` is installed and executable by `service_role`.

## Verification

```sh
npm test
npm run build
npm audit
```

`npm audit` needs registry access. See [`SECURITY.md`](SECURITY.md) for the security model and known limits.

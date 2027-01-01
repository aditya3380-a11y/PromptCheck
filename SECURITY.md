# Security model and limits

- **Browser secrets:** only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are build-time browser variables. That second variable contains the public Supabase Publishable key. Gemini and Supabase Secret credentials remain in the Netlify function environment.
- **Authentication:** `run-tests.js` sends the bearer token to Supabase `/auth/v1/user` and requires a valid user before quota or Gemini calls. The app uses Supabase Auth with Google OAuth and email/password.
- **Authorization:** RLS is enabled on all four workspace data tables. Policies scope reads and writes through the workspace owner. The browser uses the publishable key and authenticated session; it does not use secret key credentials.
- **Quota:** the quota table denies access to `anon` and `authenticated`. Only `service_role` may execute the security definer RPC. Its upsert increments atomically for a UTC day, at 20 attempts per user fingerprint. A failed quota check blocks the Gemini call.
- **Inputs and injection:** server validation bounds body size, prompt/input/value lengths, case count, and rule names. Database access uses Supabase query builders and bound RPC parameters. Prompts and test inputs are user supplied and sent to Gemini as the user’s own test material; the application does not append hidden server instructions.
- **Browser storage and rendering:** localStorage contains app drafts, runs, preferences, and the public Supabase URL/publishable key only. React renders user strings as text; there is no `dangerouslySetInnerHTML`. CSV export quotes fields and prefixes formula-like values. CSV import is size, row, and field bounded.
- **Transport and headers:** the browser sends the session token in an Authorization header, not a cookie. Netlify security headers deny framing, disable MIME sniffing, limit referrer detail, and disable unused device permissions. The functions are same-origin; no wildcard CORS is enabled.

## Known limits

The daily limit is per Supabase account, so multiple accounts can bypass it. Set Gemini provider spending limits and monitor usage. Quota rows need periodic cleanup. The runner has a request timeout and per-request case limit, and a site-wide daily run limit (`GLOBAL_DAILY_LIMIT`, default 200), which is not a substitute for a provider spend cap. Live prompt data is sent to Google Gemini; Google’s free tier may use it to improve products. Do not send private or confidential content.

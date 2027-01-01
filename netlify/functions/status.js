export async function handler() {
  // Match run-tests.js: auth verification, atomic quota, and Gemini all need to be configured.
  const configured = Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_MODEL?.trim()
    && process.env.SUPABASE_URL?.trim()
    && (process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())
    && process.env.RATE_LIMIT_SALT?.trim())
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify({ configured }),
  }
}

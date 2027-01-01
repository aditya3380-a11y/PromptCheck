import { createHmac } from 'node:crypto'

// Daily quota per signed-in user. The database performs the counter increment atomically across function instances.
// The user id is hashed with the server-only salt, so the quota table does not store raw user ids.
export async function consumeQuota(userId) {
  const url = process.env.SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  const salt = process.env.RATE_LIMIT_SALT?.trim()
  if (!url || !key || !salt || typeof userId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) throw new Error('quota-unconfigured')
  const fingerprint = createHmac('sha256', salt).update('user:' + userId).digest('hex')
  const response = await fetch(url.replace(/\/$/, '') + '/rest/v1/rpc/consume_promptcheck_quota', {
    method: 'POST',
    // Supabase's newer sb_secret_ keys are API keys, not JWTs. Send the key
    // through apikey only; PostgREST maps it to the service_role database role.
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_key: fingerprint, p_limit: 20 }),
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error('quota-unavailable')
  const allowed = await response.json()
  if (typeof allowed !== 'boolean') throw new Error('quota-unavailable')
  return allowed
}

// Site-wide daily ceiling, so many accounts cannot run up the Gemini bill. Reuses the same atomic counter.
export async function consumeGlobalQuota() {
  const url = process.env.SUPABASE_URL?.trim()
  const key = process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  const salt = process.env.RATE_LIMIT_SALT?.trim()
  if (!url || !key || !salt) throw new Error('quota-unconfigured')
  const configured = Number(process.env.GLOBAL_DAILY_LIMIT)
  const limit = Number.isInteger(configured) && configured >= 1 && configured <= 1000 ? configured : 200
  const response = await fetch(url.replace(/\/$/, '') + '/rest/v1/rpc/consume_promptcheck_quota', {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_key: createHmac('sha256', salt).update('global').digest('hex'), p_limit: limit }),
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error('quota-unavailable')
  const allowed = await response.json()
  if (typeof allowed !== 'boolean') throw new Error('quota-unavailable')
  return allowed
}

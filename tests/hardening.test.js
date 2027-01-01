import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'
import { consumeGlobalQuota } from '../netlify/quota.js'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('landing reset does not override spacing classes', () => {
  assert.match(read('src/styles.css'), /:where\(\.lp h1, \.lp h2, \.lp h3, \.lp p\) \{ margin: 0; \}/)
})

test('unknown provider errors are not shown to users', async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true } })
  try {
    const { safeMessage } = await server.ssrLoadModule('/src/errors.ts')
    assert.equal(safeMessage('relation "secret_table" does not exist', 'Try again.'), 'Try again.')
    assert.equal(safeMessage('Invalid login credentials', 'x'), 'Wrong email or password.')
  } finally { await server.close() }
})

test('site-wide quota uses the configured limit and fails closed', async () => {
  const keys = ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'RATE_LIMIT_SALT', 'GLOBAL_DAILY_LIMIT']
  const previous = Object.fromEntries(keys.map(k => [k, process.env[k]]))
  const originalFetch = globalThis.fetch
  try {
    Object.assign(process.env, { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_SECRET_KEY: 'test', RATE_LIMIT_SALT: 'salt', GLOBAL_DAILY_LIMIT: '50' })
    let sent
    globalThis.fetch = async (url, options) => { sent = JSON.parse(options.body); return new Response('false') }
    assert.equal(await consumeGlobalQuota(), false)
    assert.equal(sent.p_limit, 50)
    globalThis.fetch = async () => new Response('', { status: 500 })
    await assert.rejects(consumeGlobalQuota())
  } finally {
    globalThis.fetch = originalFetch
    for (const k of keys) previous[k] === undefined ? delete process.env[k] : process.env[k] = previous[k]
  }
})

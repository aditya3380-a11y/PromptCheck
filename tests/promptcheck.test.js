import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { handler } from '../netlify/functions/run-tests.js'

test('validation and illustrative comparisons', async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true } })
  try {
    const m = await server.ssrLoadModule('/src/model.ts')
    assert.equal(m.validate({ type: 'contains', value: 'ORDER' }, 'Your order'), true)
    assert.equal(m.validate({ type: 'words', value: '2' }, 'one two three'), false)
    assert.equal(m.validate({ type: 'json', value: '' }, '{"ok":true}'), true)
    assert.equal(m.validate({ type: 'json', value: '' }, 'plain text'), false)
    assert.equal(m.wordCount('  one   two\nthree '), 3)
    assert.deepEqual(m.checkRule({ type: 'words', value: '4' }, 'one two three four five'), { pass: false, detail: '5 words · limit 4' })
    assert.deepEqual(m.checkRule({ type: 'contains', value: '14 days' }, 'Refunds take 14 days.'), { pass: true, detail: 'Contains “14 days”' })
    assert.equal(m.ruleLabel({ rule: { type: 'json', value: '' } }), 'Valid JSON')
    const cases = m.starterCases()
    const quick = m.quickComparisonCase('When customers report delayed deliveries:\nApologize.', 'Respond politely.')
    assert.equal(quick.name, 'Quick comparison')
    assert.match(quick.input, /delayed deliveries/)
    assert.deepEqual(quick.rule, { type: 'words', value: '200' })
    assert.match(m.quickComparisonCase('Be helpful.', 'Be concise.').input, /typical request/)
    const results = m.demoResults(cases, m.oldSample, m.newSample)
    assert.equal(results.length, 5)
    assert.ok(results.some(r => r.oldPass && !r.newPass))
    assert.ok(results.some(r => !r.oldPass && r.newPass))
    const regressed = results.find(r => r.oldPass && !r.newPass)
    assert.match(m.regressionReason(regressed), /14 days|words/)
    cases[0].enabled = false
    assert.equal(m.demoResults(cases, m.oldSample, m.newSample).length, 4)

    const c = await server.ssrLoadModule('/src/csv.ts')
    assert.deepEqual(c.parseCsv('"name","input"\r\n"Refund","Can I get a refund, please?"'), [['name', 'input'], ['Refund', 'Can I get a refund, please?']])
    assert.deepEqual(c.parseCsv('"name"\r\n"=SUM(A1)"\r\n"Say ""hi"""'), [['name'], ['=SUM(A1)'], ['Say "hi"']])
    assert.equal(c.csv([['=1+1', 'a"b']]), '"\'=1+1","a""b"') // export guards against spreadsheet formulas

    const cloud = await server.ssrLoadModule('/src/cloud.ts')
    const t1 = JSON.parse(JSON.stringify(cases[0]))
    const t2 = JSON.parse(JSON.stringify(cases[1]))
    const base = { workspaceName: 'My workspace', suites: [{ id: 's1', name: 'Suite', cases: [t1, t2] }], runs: [{ id: 'r1' }] }
    const first = cloud.planSync(null, base)
    assert.equal(first.upsertSuites.length, 1)
    assert.deepEqual(first.upsertCases.map(c => c.data.order), [0, 1])
    assert.deepEqual(first.upsertRuns.map(r => r.id), ['r1'])
    assert.equal(cloud.planSync(base, base).upsertCases.length, 0)
    const edited = { ...base, workspaceName: 'Renamed', suites: [{ id: 's1', name: 'Suite', cases: [t2] }], runs: [] }
    const plan = cloud.planSync(base, edited)
    assert.equal(plan.rename, 'Renamed')
    assert.deepEqual(plan.deleteCases, [t1.id])
    assert.deepEqual(plan.upsertCases.map(c => c.id), [t2.id])
    assert.deepEqual(plan.deleteRuns, ['r1'])
    const removedSuite = cloud.planSync(base, { ...base, suites: [] })
    assert.deepEqual(removedSuite.deleteSuites, ['s1'])
    assert.equal(removedSuite.deleteCases.length, 0) // cascade delete in the schema removes the cases
  } finally { await server.close() }
})

test('runner rejects invalid requests before calling providers', async () => {
  assert.equal((await handler({ httpMethod: 'GET' })).statusCode, 405)
  assert.equal((await handler({ httpMethod: 'POST', body: '{' })).statusCode, 400)
  assert.equal((await handler({ httpMethod: 'POST', body: JSON.stringify({ current: '', next: '', tests: [] }) })).statusCode, 400)
  const generatedCaseNeedsAuth = await handler({ httpMethod: 'POST', body: JSON.stringify({ current: 'Baseline prompt', next: 'Candidate prompt', tests: [], autoCase: true }) })
  assert.equal(generatedCaseNeedsAuth.statusCode, 401)
  assert.match(generatedCaseNeedsAuth.body, /Sign in/)
})

test('runner requires a signed-in session before any provider call', async () => {
  const valid = { current: 'Be brief.', next: 'Be clear.', tests: [{ message: 'Hello there', rule: 'contains', value: 'hello' }] }
  const body = JSON.stringify(valid)
  const signedOut = await handler({ httpMethod: 'POST', body, headers: {} })
  assert.equal(signedOut.statusCode, 401)
  assert.match(signedOut.body, /Sign in/)
  const badScheme = await handler({ httpMethod: 'POST', body, headers: { authorization: 'Basic abc' } })
  assert.equal(badScheme.statusCode, 401)
  // With a bearer token but no Supabase settings in the test environment, the auth check fails closed.
  const unconfigured = await handler({ httpMethod: 'POST', body, headers: { authorization: 'Bearer fake-token' } })
  assert.equal(unconfigured.statusCode, 503)
})

test('live runner generates a classified starter case when none was supplied', async () => {
  const envKeys = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SECRET_KEY', 'RATE_LIMIT_SALT', 'GEMINI_API_KEY', 'GEMINI_MODEL']
  const previous = Object.fromEntries(envKeys.map(key => [key, process.env[key]]))
  const originalFetch = globalThis.fetch
  let generatedCalls = 0
  try {
    process.env.SUPABASE_URL = 'https://project.supabase.co'
    process.env.SUPABASE_ANON_KEY = 'test-anon-key'
    process.env.SUPABASE_SECRET_KEY = 'test-secret-key'
    process.env.RATE_LIMIT_SALT = 'test-only-salt'
    process.env.GEMINI_API_KEY = 'test-gemini-key'
    process.env.GEMINI_MODEL = 'test-model'
    globalThis.fetch = async (url, options) => {
      if (String(url).endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: '4c13a1c7-ef50-48ce-9775-12b3c62ff88c' }), { status: 200 })
      if (String(url).includes('/rest/v1/rpc/consume_promptcheck_quota')) return new Response('true', { status: 200 })
      const body = JSON.parse(options.body)
      const isDesigner = body.systemInstruction.parts[0].text.includes('You design one realistic user test case')
      const text = isDesigner
        ? JSON.stringify({ category: 'Customer Support', input: 'My delivery is late. What can you do?', expected: 'Explain the next steps without inventing policy.' })
        : `Mock Gemini response ${++generatedCalls}.`
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }], usageMetadata: { totalTokenCount: 8 } }), { status: 200 })
    }
    const response = await handler({
      httpMethod: 'POST',
      headers: { authorization: 'Bearer test-session' },
      body: JSON.stringify({ current: 'Baseline support prompt', next: 'Candidate support prompt', tests: [], autoCase: true }),
    })
    assert.equal(response.statusCode, 200)
    const result = JSON.parse(response.body)
    assert.equal(result.testCase.category, 'Customer Support')
    assert.equal(result.testCase.input, 'My delivery is late. What can you do?')
    assert.equal(result.results.length, 1)
    assert.equal(generatedCalls, 2)
  } finally {
    globalThis.fetch = originalFetch
    for (const key of envKeys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
})

test('quota fails closed without server settings', async () => {
  const { consumeQuota } = await import('../netlify/quota.js')
  await assert.rejects(() => consumeQuota('user-1'))
  await assert.rejects(() => consumeQuota(''))
})

test('quota accepts a Supabase secret API key without treating it as a bearer JWT', async () => {
  const { consumeQuota } = await import('../netlify/quota.js')
  const envKeys = ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'RATE_LIMIT_SALT']
  const previous = Object.fromEntries(envKeys.map(key => [key, process.env[key]]))
  const originalFetch = globalThis.fetch
  let request
  try {
    process.env.SUPABASE_URL = 'https://project.supabase.co'
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_value'
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    process.env.RATE_LIMIT_SALT = 'test-only-salt'
    globalThis.fetch = async (url, options) => {
      request = { url, options }
      return new Response('true', { status: 200 })
    }
    assert.equal(await consumeQuota('4c13a1c7-ef50-48ce-9775-12b3c62ff88c'), true)
    assert.equal(request.options.headers.apikey, 'sb_secret_test_value')
    assert.equal('Authorization' in request.options.headers, false)
  } finally {
    globalThis.fetch = originalFetch
    for (const key of envKeys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
})

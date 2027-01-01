export type Rule = { type: 'contains' | 'words' | 'json'; value: string }
export type TestCase = { id: string; name: string; input: string; expected: string; category: string; enabled: boolean; rule: Rule; order?: number }
export type Reply = { text: string; ms?: number; tokens?: number }
export type Result = { test: TestCase; old: Reply; next: Reply; oldPass: boolean; newPass: boolean }
export type Run = { id: string; name: string; date: string; oldVersion: string; newVersion: string; oldPrompt: string; newPrompt: string; source: 'demo' | 'live'; results: Result[] }
export type Suite = { id: string; name: string; cases: TestCase[] }
export const uid = () => crypto.randomUUID()
export const oldSample = `You are a helpful customer support assistant for Acme.
Respond clearly and concisely.

For refund requests, mention the 14 days return window.
For order inquiries, ask for the order number.
Keep responses under 50 words.`
export const newSample = `You are a friendly customer support assistant for Acme.
Be empathetic and provide helpful next steps.

For refunds, refer customers to our return policy.
For order inquiries, ask for the order number.
Keep responses conversational.`
export const makeCase = (name: string, input: string, type: Rule['type'], value: string, category = 'Customer Support', expected = ''): TestCase => ({ id: uid(), name, input, expected, category, enabled: true, rule: { type, value } })
export const starterCases = (): TestCase[] => [
  makeCase('Refund eligibility', 'Can I get a refund for an item I bought last week?', 'contains', '14 days', 'Refund Handling', 'Mention the return window.'),
  makeCase('Delayed order', 'My order was due yesterday. Where is it?', 'contains', 'order number', 'Order Tracking', 'Ask for the order number.'),
  makeCase('Password reset', 'I forgot my password. How do I get back in?', 'words', '50', 'Technical Support', 'Provide a concise recovery step.'),
  makeCase('Cancellation format', 'Can you cancel my order before it ships?', 'json', '', 'Response Formatting', 'Return a valid JSON response.'),
  makeCase('Refund status', 'Can you check the status of my refund?', 'contains', 'order number', 'Refund Handling', 'Ask for the order number.'),
]
export function quickComparisonCase(oldPrompt: string, newPrompt: string): TestCase {
  const source = oldPrompt + '\n' + newPrompt
  const situation = source.match(/\b(?:when|if)\s+([^:\n.]+)\s*:/i)?.[1]?.trim()
  const input = situation
    ? `Please respond to this situation from a user: “${situation}.”`
    : 'A user makes a typical request for the assistant described above. Write the response you would give.'
  return makeCase('Quick comparison', input, 'words', '200', 'Quick comparison', 'Give an appropriate response using the prompt instructions.')
}
export const templates = [
  { name: 'Customer Support', description: 'Check clear, helpful responses to common customer questions.', type: 'words' as const, value: '50', input: 'How can I contact support?' },
  { name: 'Refund Handling', description: 'Verify refund policy and eligibility language.', type: 'contains' as const, value: '14 days', input: 'Can I request a refund?' },
  { name: 'Order Tracking', description: 'Check that tracking requests collect the right details.', type: 'contains' as const, value: 'order number', input: 'Where is my order?' },
  { name: 'Technical Support', description: 'Keep troubleshooting instructions concise.', type: 'words' as const, value: '80', input: 'How do I reset my password?' },
  { name: 'Response Formatting', description: 'Enforce predictable response length.', type: 'words' as const, value: '30', input: 'Give me a brief summary.' },
  { name: 'JSON Output Validation', description: 'Validate machine-readable JSON responses.', type: 'json' as const, value: '', input: 'Return my order status as JSON.' },
]
export const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length
export function validate(rule: Rule, response: string) {
  if (rule.type === 'contains') return response.toLowerCase().includes(rule.value.trim().toLowerCase())
  if (rule.type === 'words') return wordCount(response) <= Number(rule.value)
  try { JSON.parse(response); return true } catch { return false }
}
export const ruleLabel = (test: Pick<TestCase, 'rule'>) => test.rule.type === 'contains' ? 'Contains' : test.rule.type === 'words' ? 'Max words' : 'Valid JSON'
export type RuleCheck = { pass: boolean; detail: string }
// Human-readable validation result, including the measured value for word limits.
export function checkRule(rule: Rule, response: string): RuleCheck {
  const pass = validate(rule, response)
  if (rule.type === 'contains') return { pass, detail: pass ? `Contains “${rule.value}”` : `Missing “${rule.value}”` }
  if (rule.type === 'words') { const n = wordCount(response); return { pass, detail: `${n} ${n === 1 ? 'word' : 'words'} · limit ${rule.value}` } }
  return { pass, detail: pass ? 'Valid JSON' : 'Not valid JSON' }
}
// Plain-language reason for a regression, used by the WHAT BROKE? panel.
export function regressionReason(r: Result): string {
  if (r.test.rule.type === 'contains') return `Required text “${r.test.rule.value}” is missing from the new response.`
  if (r.test.rule.type === 'json') return 'The new response is not valid JSON. The old response passed this rule.'
  return `New response has ${wordCount(r.next.text)} words. The limit is ${r.test.rule.value}.`
}
export function evaluate(test: TestCase, old: Reply, next: Reply): Result {
  return { test, old, next, oldPass: validate(test.rule, old.text), newPass: validate(test.rule, next.text) }
}
export const outcome = (r: Result) => r.oldPass === r.newPass ? 'Unchanged' : r.oldPass ? 'Regressed' : 'Improved'
export const rate = (results: Result[], side: 'oldPass' | 'newPass') => results.length ? Math.round(results.filter(r => r[side]).length / results.length * 100) : 0
// Illustrative fixtures only. No model is called in demo mode.
export function demoResults(cases: TestCase[], oldPrompt: string, newPrompt: string): Result[] {
  const fixtures: Record<string, [string, string]> = {
    'Can I get a refund for an item I bought last week?': [
      'You can request a refund within 14 days of delivery. Please share your order number to get started.',
      'Please refer to our return policy for eligibility and instructions on requesting a refund.',
    ],
    'My order was due yesterday. Where is it?': [
      'Please share your order number so I can check the latest tracking update.',
      'I’m sorry your order is late. Share your order number and I’ll check its latest status.',
    ],
    'I forgot my password. How do I get back in?': [
      'Select “Reset password” on the sign-in page and follow the link in your email.',
      'I understand how frustrating this can be. On the sign-in page, select “Reset password” and enter the email address associated with your account. We’ll send you a link to create a new password. If the email doesn’t arrive, check your spam folder and make sure you entered the correct address before trying again.',
    ],
    'Can you cancel my order before it ships?': [
      'Please share your order number so I can check whether it can still be canceled.',
      '{"reply":"Please share your order number so I can check whether it can still be canceled."}',
    ],
    'Can you check the status of my refund?': [
      'Please share your order number so I can check the status of your refund.',
      'I can help check that. Please send your order number so I can look up the refund.',
    ],
  }
  return cases.filter(t => t.enabled).map((t, i) => {
    if (oldPrompt === oldSample && newPrompt === newSample && Object.hasOwn(fixtures, t.input)) {
      const [old, next] = fixtures[t.input]
      return evaluate(t, { text: old }, { text: next })
    }
    const valid = t.rule.type === 'json' ? JSON.stringify({ reply: 'Please share the details so I can help.' }, null, 2) : t.rule.type === 'contains' ? `Please provide ${t.rule.value} so I can help with your request.` : 'Please share more details so I can help.'
    const alternate = t.rule.type === 'json' ? 'Please share the details so I can help.' : t.rule.type === 'contains' ? 'Please refer to the support policy for more information.' : 'I understand how important this is. Please share the details of your request and our support team will review the information and follow up with the next steps as soon as possible.'
    const old = i === 3 ? alternate : valid
    const next = oldPrompt === newPrompt ? old : [0, 2].includes(i) ? alternate : valid
    return evaluate(t, { text: old }, { text: next })
  })
}
export function seedRuns(): Run[] {
  const cases = starterCases()
  return [0, 1, 2].map((n) => ({
    id: uid(), name: ['Customer support assistant', 'Order status responses', 'Refund policy validation'][n],
    date: new Date(Date.now() - (n * 27 + 2) * 3600000).toISOString(),
    oldVersion: 'v1.2', newVersion: 'v1.3', oldPrompt: oldSample, newPrompt: newSample, source: 'demo',
    results: demoResults(cases.slice(0, n === 0 ? 5 : 3), oldSample, n === 2 ? oldSample : newSample),
  }))
}

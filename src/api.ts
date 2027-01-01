import { evaluate, type TestCase } from './model'

export async function executeLive(oldPrompt: string, newPrompt: string, cases: TestCase[], token: string, generateCase = false) {
  if (typeof token !== 'string' || !token.trim()) throw new Error('Sign in to run live comparisons.')
  const active = cases.filter(t => t.enabled)
  const response = await fetch('/.netlify/functions/run-tests', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ current: oldPrompt, next: newPrompt, tests: active.map(t => ({ message: t.input, rule: t.rule.type, value: t.rule.value })), autoCase: generateCase }),
    signal: AbortSignal.timeout(30000),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(data?.results)) throw new Error(data?.error || 'Live execution requires a configured Netlify function.')
  const testCase: TestCase | undefined = generateCase ? data.testCase : undefined
  const effective = generateCase && testCase ? [testCase] : active
  if (effective.length === 0 || data.results.length !== effective.length || !data.results.every((p: any) => typeof p.old?.text === 'string' && typeof p.next?.text === 'string')) throw new Error('The runner returned an incomplete result.')
  return { results: effective.map((t, i) => evaluate(t, data.results[i].old, data.results[i].next)), testCase }
}

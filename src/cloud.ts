import type { SupabaseClient } from '@supabase/supabase-js'
import { safeMessage } from './errors'
import type { Run, Suite, TestCase } from './model'

// Cloud snapshots map one-to-one to the rows in supabase/schema.sql:
// promptcheck_workspaces, promptcheck_suites, promptcheck_cases (jsonb data), promptcheck_runs (jsonb data).
export type CloudSnapshot = { workspaceName: string; suites: Suite[]; runs: Run[] }
export type CloudPlan = {
  rename?: string
  deleteSuites: string[]
  upsertSuites: { id: string; name: string }[]
  upsertCases: { id: string; suite_id: string; data: TestCase & { order: number } }[]
  deleteCases: string[]
  upsertRuns: Run[]
  deleteRuns: string[]
}
export type CloudState = { workspaceId: string; workspaceName: string; suites: Suite[]; runs: Run[] }

// planSync compares the last synced snapshot with the current state and returns only the changed rows.
export function planSync(prev: CloudSnapshot | null, next: CloudSnapshot): CloudPlan {
  const plan: CloudPlan = { deleteSuites: [], upsertSuites: [], upsertCases: [], deleteCases: [], upsertRuns: [], deleteRuns: [] }
  if (prev && prev.workspaceName !== next.workspaceName) plan.rename = next.workspaceName
  const prevSuites = new Map((prev?.suites || []).map(s => [s.id, s]))
  const nextSuiteIds = new Set(next.suites.map(s => s.id))
  plan.deleteSuites = [...prevSuites.keys()].filter(id => !nextSuiteIds.has(id))
  plan.upsertSuites = next.suites
    .filter(s => { const p = prevSuites.get(s.id); return !p || p.name !== s.name })
    .map(s => ({ id: s.id, name: s.name }))
  for (const s of next.suites) {
    const p = prevSuites.get(s.id)
    if (p && JSON.stringify(p.cases) === JSON.stringify(s.cases)) continue
    // Case order is kept inside the jsonb data because the schema has no position column.
    plan.upsertCases.push(...s.cases.map((t, i) => ({ id: t.id, suite_id: s.id, data: { ...t, order: i } })))
    const nextIds = new Set(s.cases.map(t => t.id))
    plan.deleteCases.push(...(p?.cases || []).filter(t => !nextIds.has(t.id)).map(t => t.id))
  }
  const prevRuns = new Map((prev?.runs || []).map(r => [r.id, r]))
  const nextRunIds = new Set(next.runs.map(r => r.id))
  plan.upsertRuns = next.runs.filter(r => !prevRuns.has(r.id))
  plan.deleteRuns = [...prevRuns.keys()].filter(id => !nextRunIds.has(id))
  return plan
}

const fail = (step: string, error: { message: string } | null) => { if (error) throw new Error(`${step}: ${safeMessage(error.message, 'Something went wrong. Try again.')}`) }

// Returns the signed-in user's first workspace, creating it when none exists.
export async function loadCloud(sb: SupabaseClient, userId: string, fallbackName: string) {
  const wsRes = await sb.from('promptcheck_workspaces').select('id, name').eq('owner_id', userId).order('created_at', { ascending: true }).limit(1)
  fail('Load workspace', wsRes.error)
  let ws = (wsRes.data as { id: string; name: string }[] | null)?.[0]
  let created = false
  if (!ws) {
    const ins = await sb.from('promptcheck_workspaces').insert({ owner_id: userId, name: fallbackName.trim() || 'My workspace' }).select('id, name').single()
    fail('Create workspace', ins.error)
    ws = ins.data as { id: string; name: string }
    created = true
  }
  const workspaceId = ws.id
  const suitesRes = await sb.from('promptcheck_suites').select('id, name').eq('workspace_id', workspaceId)
  fail('Load suites', suitesRes.error)
  const suiteRows = ((suitesRes.data || []) as { id: string; name: string }[]).sort((a, b) => a.name.localeCompare(b.name))
  const casesBySuite = new Map<string, TestCase[]>()
  if (suiteRows.length) {
    const casesRes = await sb.from('promptcheck_cases').select('id, suite_id, data').in('suite_id', suiteRows.map(s => s.id))
    fail('Load test cases', casesRes.error)
    const grouped = new Map<string, { id: string; data: TestCase & { order?: number } }[]>()
    for (const row of (casesRes.data || []) as { id: string; suite_id: string; data: TestCase & { order?: number } }[]) {
      grouped.set(row.suite_id, [...(grouped.get(row.suite_id) || []), row])
    }
    for (const [sid, rows] of grouped) {
      rows.sort((a, b) => (a.data.order ?? 0) - (b.data.order ?? 0))
      // The case row id is the source of truth; drop the helper order field from app state.
      casesBySuite.set(sid, rows.map(({ id, data: { order: _order, ...data } }) => ({ ...data, id })))
    }
  }
  const suites: Suite[] = suiteRows.map(s => ({ id: s.id, name: s.name, cases: casesBySuite.get(s.id) || [] }))
  const runsRes = await sb.from('promptcheck_runs').select('id, created_at, data').eq('workspace_id', workspaceId).order('created_at', { ascending: false })
  fail('Load run history', runsRes.error)
  const runs: Run[] = ((runsRes.data || []) as { id: string; created_at: string; data: Run }[])
    .map(row => ({ ...row.data, id: row.id, date: row.created_at }))
  return { created, state: { workspaceId, workspaceName: ws.name, suites, runs } as CloudState }
}

export async function syncCloud(sb: SupabaseClient, workspaceId: string, next: CloudSnapshot, prev: CloudSnapshot | null) {
  const plan = planSync(prev, next)
  const run = async (step: string, query: PromiseLike<{ error: { message: string } | null }>) => fail(step, (await query).error)
  if (plan.rename) await run('Rename workspace', sb.from('promptcheck_workspaces').update({ name: plan.rename }).eq('id', workspaceId))
  if (plan.deleteSuites.length) await run('Delete suites', sb.from('promptcheck_suites').delete().in('id', plan.deleteSuites))
  if (plan.upsertSuites.length) await run('Save suites', sb.from('promptcheck_suites').upsert(plan.upsertSuites.map(s => ({ ...s, workspace_id: workspaceId })), { onConflict: 'id' }))
  // Run inserts before case deletes is not required: cases belong to suites and suites are only deleted with their cases.
  if (plan.upsertCases.length) await run('Save test cases', sb.from('promptcheck_cases').upsert(plan.upsertCases, { onConflict: 'id' }))
  if (plan.deleteCases.length) await run('Delete test cases', sb.from('promptcheck_cases').delete().in('id', plan.deleteCases))
  if (plan.upsertRuns.length) await run('Save runs', sb.from('promptcheck_runs').upsert(plan.upsertRuns.map(r => ({ id: r.id, workspace_id: workspaceId, created_at: r.date, data: r })), { onConflict: 'id' }))
  if (plan.deleteRuns.length) await run('Delete runs', sb.from('promptcheck_runs').delete().in('id', plan.deleteRuns))
}

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { type TestCase, type Run, type Suite, type Rule, uid, oldSample, newSample, starterCases, templates, makeCase, demoResults, seedRuns, rate, quickComparisonCase } from './model'
import { executeLive } from './api'
import { Icon, Button, Modal, Empty, Logo, formatDate } from './ui'
import { Editor } from './Editor'
import { CaseForm, CaseTable, type BulkAction } from './CaseTable'
import { RunTable, ResultsSkeleton, ResultsView } from './Results'
import { RunInsights } from './Charts'
import { csv, parseCsv, download } from './csv'
import { getSupabase, supabaseReady, signInWithGoogle, signInWithEmail, signUpWithEmail, sendResetEmail, signOut, authCallbackInfo, clearAuthCallback, restoreAuthRoute, type Session } from './supabase'
import { safeMessage } from './errors'
import { loadCloud, syncCloud, type CloudSnapshot } from './cloud'
import Landing from './Landing'

type Page = 'Home' | 'Dashboard' | 'New Comparison' | 'Test Cases' | 'Run History' | 'Templates' | 'Documentation' | 'Settings'
type Target = 'draft' | 'suite'
type Template = typeof templates[number]

const nav: { label: Page; icon: string }[] = [
  { label: 'Dashboard', icon: 'dashboard' }, { label: 'New Comparison', icon: 'compare' }, { label: 'Test Cases', icon: 'cases' }, { label: 'Run History', icon: 'history' }, { label: 'Templates', icon: 'layers' },
]
const resources: { label: Page; icon: string }[] = [{ label: 'Documentation', icon: 'book' }, { label: 'Settings', icon: 'settings' }]
const slugs: Record<Page, string> = { Home: 'home', Dashboard: 'dashboard', 'New Comparison': 'compare', 'Test Cases': 'cases', 'Run History': 'history', Templates: 'templates', Documentation: 'docs', Settings: 'settings' }
const pageFromSlug = (slug: string) => (Object.keys(slugs) as Page[]).find(p => slugs[p] === slug)

// Hash routes keep the browser back button, refresh and deep links working without a router dependency.
function parseHash(): { page: Page; runId: string | null } {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  if (parts[0] === 'history' && parts[1]) {
    let runId = parts[1]
    try { runId = decodeURIComponent(parts[1]) } catch { /* Keep the raw segment. */ }
    return { page: 'Run History', runId }
  }
  return { page: parts[0] ? pageFromSlug(parts[0]) || 'New Comparison' : 'Home', runId: null }
}
const routeHash = (p: Page, runId?: string | null) => '#/' + slugs[p] + (runId ? '/' + encodeURIComponent(runId) : '')

function load<T,>(key: string, fallback: () => T): T {
  try { const raw = localStorage.getItem('promptcheck:' + key); return raw ? JSON.parse(raw) as T : fallback() } catch { return fallback() }
}
const matchesCase = (t: TestCase, q: string) => { const s = q.trim().toLowerCase(); return !s || [t.name, t.input, t.expected, t.category].some(v => v.toLowerCase().includes(s)) }
const matchesRun = (r: Run, q: string) => { const s = q.trim().toLowerCase(); return !s || [r.name, r.oldVersion, r.newVersion].some(v => v.toLowerCase().includes(s)) }

export default function App() {
  const [page, setPage] = useState<Page>(() => parseHash().page)
  const pageRef = useRef(page); pageRef.current = page
  const [openedRunId, setOpenedRunId] = useState<string | null>(() => parseHash().runId)
  const [theme, setTheme] = useState(() => load('theme', () => 'light'))
  const [runs, setRuns] = useState<Run[]>(() => load('runs', seedRuns))
  const [suites, setSuites] = useState<Suite[]>(() => load('suites', () => [{ id: uid(), name: 'Customer support', cases: starterCases() }]))
  const [cases, setCases] = useState<TestCase[]>(() => load('draftCases', starterCases))
  const [oldPrompt, setOldPrompt] = useState(() => load('oldPrompt', () => oldSample))
  const [newPrompt, setNewPrompt] = useState(() => load('newPrompt', () => newSample))
  const [oldVersion, setOldVersion] = useState(() => { const value = load('oldVersion', () => 'Baseline'); return ['v1', 'v1.2'].includes(value) ? 'Baseline' : value })
  useEffect(() => { document.documentElement.dataset.route = page === 'Home' ? 'home' : 'app' }, [page])
  const [newVersion, setNewVersion] = useState(() => { const value = load('newVersion', () => 'Candidate'); return ['v2', 'v1.3'].includes(value) ? 'Candidate' : value })
  const [configured, setConfigured] = useState(false)
  const [name, setName] = useState(() => load('name', () => 'Customer support assistant'))
  const [picked, setPicked] = useState<string[]>(() => load('picked', () => []))
  const [mode, setMode] = useState<'demo' | 'live'>('demo')
  const [running, setRunning] = useState(false)
  const [runError, setRunError] = useState('')
  const [lastRun, setLastRun] = useState<Run | null>(null)
  const [modal, setModal] = useState<'case' | 'suite' | 'auth' | 'profile' | 'welcome' | 'confirm' | 'choose' | null>(null)
  const [editing, setEditing] = useState<TestCase | undefined>()
  const [caseTarget, setCaseTarget] = useState<Target>('draft')
  const [suiteId, setSuiteId] = useState(() => suites[0]?.id || '')
  const [query, setQuery] = useState('')
  const [caseQuery, setCaseQuery] = useState('')
  const [runQuery, setRunQuery] = useState('')
  const [runSource, setRunSource] = useState<'All sources' | 'live' | 'demo'>('All sources')
  const [category, setCategory] = useState('All categories')
  const [toast, setToast] = useState('')
  const [menu, setMenu] = useState<'profile' | 'topProfile' | 'workspace' | null>(null)
  const [mobileNav, setMobileNav] = useState(false)
  const [confirm, setConfirm] = useState<{ text: string; action: () => void } | null>(null)
  const [authMode, setAuthMode] = useState('Sign in')
  const [fieldValue, setFieldValue] = useState('')
  const [workspace, setWorkspace] = useState(() => load('workspace', () => 'My workspace'))
  const [session, setSession] = useState<Session | null>(null)
  const [cloudWorkspaceId, setCloudWorkspaceId] = useState<string | null>(null)
  const [syncState, setSyncState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [syncError, setSyncError] = useState('')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authInfo, setAuthInfo] = useState('')
  const [profileName, setProfileName] = useState(() => load('profileName', () => ''))
  const cloudSnapRef = useRef<CloudSnapshot | null>(null)
  const cloudEpochRef = useRef(0)
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve())
  const fileInput = useRef<HTMLInputElement>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const notify = (s: string) => { setToast(s); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), 3200) }
  const openAuth = (mode = 'Sign in') => { setAuthMode(mode); setAuthBusy(false); setAuthError(''); setAuthInfo(''); setAuthPassword(''); setModal('auth'); setMenu(null) }
  const closeAuth = () => { setModal(null); setAuthBusy(false); setAuthError(''); setAuthInfo(''); setAuthPassword('') }
  const userLabel = session ? String(session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email || 'Personal account') : (profileName || 'Personal account')
  const userInitials = userLabel === 'Personal account' ? 'PC' : (userLabel.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join('') || 'PC')
  const googleAuth = async () => {
    setAuthBusy(true); setAuthError(''); setAuthInfo('')
    try { await signInWithGoogle() } catch (e) { setAuthError(e instanceof Error ? e.message : 'Google sign-in failed'); setAuthBusy(false) }
  }
  const emailAuth = async () => {
    const email = authEmail.trim()
    if (!email || (authMode !== 'Forgot password' && authPassword.length < 6)) { setAuthError(authMode === 'Forgot password' ? 'Enter your email address.' : 'Enter your email and a password of at least 6 characters.'); return }
    setAuthBusy(true); setAuthError(''); setAuthInfo('')
    try {
      if (authMode === 'Sign in') { await signInWithEmail(email, authPassword); closeAuth(); notify('Signed in'); if (pageRef.current === 'Home') navigate('Dashboard'); return }
      if (authMode === 'Sign up') {
        if (await signUpWithEmail(email, authPassword)) { closeAuth(); notify('Account created and signed in'); if (pageRef.current === 'Home') navigate('Dashboard'); return }
        setAuthInfo('Check your email to confirm your account, then sign in.')
      } else { await sendResetEmail(email); setAuthInfo('Password reset link sent. Check your email.') }
    } catch (e) { setAuthError(e instanceof Error ? e.message : 'Authentication failed') }
    finally { setAuthBusy(false); setAuthPassword('') }
  }
  const doSignOut = async () => {
    try {
      await signOut(); setMenu(null); setCloudWorkspaceId(null); setSyncState('idle'); notify('Signed out')
      // Start local mode clean so data from one account is not uploaded to another account.
      const localSuite: Suite = { id: uid(), name: 'Customer support', cases: starterCases() }
      setSuites([localSuite]); setSuiteId(localSuite.id); setRuns(seedRuns()); setCases(starterCases()); setName('Customer support assistant'); setWorkspace('My workspace'); setLastRun(null); setOpenedRunId(null); setPicked([])
    } catch (e) { notify(e instanceof Error ? e.message : 'Sign out failed') }
  }

  // Draft text is saved after a short pause. Runs and suites are saved with the same pass.
  const valuesRef = useRef<Record<string, unknown>>({})
  valuesRef.current = { theme, runs, suites, draftCases: cases, oldPrompt, newPrompt, oldVersion, newVersion, name, workspace, picked, profileName }
  const persist = useCallback(() => {
    try { Object.entries(valuesRef.current).forEach(([k, v]) => localStorage.setItem('promptcheck:' + k, JSON.stringify(v))) } catch { /* Storage may be unavailable. */ }
  }, [])
  useEffect(() => { const timer = setTimeout(persist, 250); return () => clearTimeout(timer) }, [persist, theme, runs, suites, cases, oldPrompt, newPrompt, oldVersion, newVersion, name, workspace, picked, profileName])
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => { setMode(session ? 'live' : 'demo') }, [session?.user.id])
  useEffect(() => { window.addEventListener('pagehide', persist); return () => window.removeEventListener('pagehide', persist) }, [persist])
  // Supabase auth session, restored on load and kept in sync with sign-in and sign-out.
  useEffect(() => {
    const sb = getSupabase()
    if (!sb) return
    let active = true
    const callback = authCallbackInfo()
    // initialize() runs the OAuth code exchange and returns its error, so a failed sign-in is shown instead of failing silently.
    void sb.auth.initialize().then(async ({ error }) => {
      const { data } = await sb.auth.getSession()
      if (!active) return
      restoreAuthRoute()
      clearAuthCallback()
      setSession(data.session)
      const providerError = callback.error || error?.message
      const problem = (providerError ? safeMessage(providerError, 'Sign-in failed. Try again.') : '') || (callback.hasCode && !data.session ? 'Sign-in did not finish. The sign-in code may have expired or your browser blocked site storage. Try again.' : '') || (callback.pending && !data.session && !callback.hasCode ? 'Sign-in did not return to this app. Please try again or contact the site owner.' : '')
      if (problem) { setAuthError(problem); setAuthInfo(''); setAuthMode('Sign in'); setModal('auth') }
      if (callback.hasCode && data.session && pageRef.current === 'Home') navigate('Dashboard')
    }).catch(() => { /* A later sign-in attempt can still succeed. */ })
    const { data } = sb.auth.onAuthStateChange((_event, next) => { if (active) setSession(next) })
    return () => { active = false; data.subscription.unsubscribe() }
  }, [])
  // Load the signed-in user's workspace. A new workspace receives the suites and runs already on this device.
  useEffect(() => {
    const sb = getSupabase()
    const user = session?.user
    if (!sb || !user) { cloudEpochRef.current++; cloudSnapRef.current = null; setCloudWorkspaceId(null); setSyncState('idle'); setSyncError(''); return }
    setCloudWorkspaceId(null)
    let cancelled = false
    const epoch = ++cloudEpochRef.current
    setSyncState('saving'); setSyncError('')
    void (async () => {
      try {
        const { state, created } = await loadCloud(sb, user.id, String(valuesRef.current.workspace || 'My workspace'))
        if (cancelled) return
        if (created) {
          cloudSnapRef.current = { workspaceName: state.workspaceName, suites: [], runs: [] }
        } else {
          cloudSnapRef.current = { workspaceName: state.workspaceName, suites: state.suites, runs: state.runs }
          setSuites(state.suites); setRuns(state.runs); setWorkspace(state.workspaceName); setLastRun(null); setOpenedRunId(null)
          setSuiteId(prev => state.suites.some(s => s.id === prev) ? prev : state.suites[0]?.id || '')
          setSyncState('saved')
        }
        setCloudWorkspaceId(state.workspaceId)
      } catch (e) {
        if (cancelled) return
        setSyncState('error'); setSyncError(e instanceof Error ? e.message : 'Could not load the workspace')
      }
    })()
    return () => { cancelled = true }
  }, [session?.user.id])
  // Push changes to Supabase after a short pause. Only changed rows are written.
  useEffect(() => {
    const sb = getSupabase()
    if (!sb || !cloudWorkspaceId) return
    const epoch = cloudEpochRef.current
    setSyncState('saving')
    const timer = setTimeout(() => {
      const next: CloudSnapshot = { workspaceName: workspace, suites, runs }
      syncQueueRef.current = syncQueueRef.current.catch(() => undefined).then(() => epoch === cloudEpochRef.current ? syncCloud(sb, cloudWorkspaceId, next, cloudSnapRef.current) : undefined).then(() => {
        if (epoch !== cloudEpochRef.current) return
        cloudSnapRef.current = next; setSyncState('saved'); setSyncError('')
      }).catch((e: unknown) => {
        if (epoch !== cloudEpochRef.current) return
        setSyncState('error'); setSyncError(e instanceof Error ? e.message : 'Sync failed')
      })
    }, 500)
    return () => clearTimeout(timer)
  }, [cloudWorkspaceId, workspace, suites, runs])
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  useEffect(() => {
    fetch('/.netlify/functions/status').then(async r => {
      if (r.ok && r.headers.get('content-type')?.includes('application/json')) setConfigured((await r.json()).configured === true)
    }).catch(() => { /* Local dev has no functions server. */ })
  }, [])

  useEffect(() => {
    if (!menu) return
    const onPointer = (e: MouseEvent) => { if (!(e.target as Element).closest('.popover, .top-profile, .workspace-wrap, .sidebar-bottom')) setMenu(null) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null) }
    document.addEventListener('mousedown', onPointer); document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onPointer); document.removeEventListener('keydown', onKey) }
  }, [menu])
  useEffect(() => {
    if (!mobileNav) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileNav(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileNav])

  const applyRoute = useCallback(() => {
    const next = parseHash()
    setPage(next.page); setOpenedRunId(next.runId)
    setMobileNav(false); setMenu(null)
    setQuery(''); setCategory('All categories'); setCaseQuery(''); setRunQuery(''); setRunSource('All sources')
    window.scrollTo(0, 0)
  }, [])
  useEffect(() => { window.addEventListener('hashchange', applyRoute); return () => window.removeEventListener('hashchange', applyRoute) }, [applyRoute])
  const navigate = (p: Page, runId?: string | null) => {
    const hash = routeHash(p, runId)
    if (window.location.hash === hash) applyRoute()
    else window.location.hash = hash
  }

  const ask = (text: string, action: () => void) => { setConfirm({ text, action }); setModal('confirm') }
  const openCase = (target: Target, t?: TestCase) => { setCaseTarget(target); setEditing(t); setModal('case') }
  const activeSuite = suites.find(s => s.id === suiteId)
  const openedRun = openedRunId ? runs.find(r => r.id === openedRunId) || null : null
  const demoRuns = runs.filter(r => r.source === 'demo').length
  const setSuiteCases = (fn: (c: TestCase[]) => TestCase[]) => setSuites(prev => prev.map(s => s.id === suiteId ? { ...s, cases: fn(s.cases) } : s))
  const mutateCases = (target: Target, fn: (c: TestCase[]) => TestCase[]) => target === 'draft' ? setCases(fn) : setSuiteCases(fn)

  const saveCase = (t: TestCase) => {
    mutateCases(caseTarget, rows => editing ? rows.map(x => x.id === t.id ? t : x) : [...rows, t])
    setModal(null); notify(editing ? 'Test case updated' : 'Test case added')
  }
  const toggleCase = (target: Target, t: TestCase) => mutateCases(target, rows => rows.map(x => x.id === t.id ? { ...x, enabled: !x.enabled } : x))
  const duplicate = (t: TestCase, target: Target) => { mutateCases(target, rows => [...rows, { ...t, id: uid(), name: t.name + ' copy' }]); notify('Test case duplicated') }
  const remove = (t: TestCase, target: Target) => ask('Delete “' + t.name + '”? This cannot be undone.', () => { mutateCases(target, rows => rows.filter(x => x.id !== t.id)); notify('Test case deleted') })
  const bulkCases = (target: Target, action: BulkAction, ids: string[]) => {
    const count = ids.length
    const label = count + ' test ' + (count === 1 ? 'case' : 'cases')
    const apply = () => {
      mutateCases(target, rows => {
        if (action === 'enable' || action === 'disable') return rows.map(r => ids.includes(r.id) ? { ...r, enabled: action === 'enable' } : r)
        if (action === 'duplicate') return [...rows, ...rows.filter(r => ids.includes(r.id)).map(r => ({ ...r, id: uid(), name: r.name + ' copy' }))]
        return rows.filter(r => !ids.includes(r.id))
      })
      notify(action === 'delete' ? label + ' deleted' : action === 'duplicate' ? label + ' duplicated' : label + (action === 'enable' ? ' enabled' : ' disabled'))
    }
    if (action === 'delete') ask('Delete ' + label + '? This cannot be undone.', apply)
    else apply()
  }

  const runComparison = async () => {
    if (running) return
    if (!oldPrompt.trim() || !newPrompt.trim()) { notify('Enter both prompt versions to run the comparison'); return }
    const needsGeneratedCase = cases.length === 0
    const runCases = needsGeneratedCase ? (mode === 'demo' ? [quickComparisonCase(oldPrompt, newPrompt)] : []) : cases.filter(t => t.enabled)
    if (!runCases.length && !needsGeneratedCase) { notify('Enable at least one test case to run the comparison'); return }
    if (mode === 'live' && !session) { notify('Sign in to run live comparisons'); openAuth('Sign in'); return }
    if (mode === 'live' && runCases.length > 10) { notify('Live runs support up to 10 cases'); return }
    setRunning(true); setRunError('')
    try {
      const token = session?.access_token
      if (mode === 'live' && (typeof token !== 'string' || !token.trim())) { openAuth('Sign in'); throw new Error('Sign in to run live comparisons.') }
      let results
      if (mode === 'live') {
        const live = await executeLive(oldPrompt, newPrompt, runCases, token as string, needsGeneratedCase)
        results = live.results
        if (live.testCase) setCases([live.testCase])
      } else {
        results = await new Promise<ReturnType<typeof demoResults>>(resolve => setTimeout(() => resolve(demoResults(runCases, oldPrompt, newPrompt)), 650))
        if (needsGeneratedCase) setCases(runCases)
      }
      const r: Run = { id: uid(), name, date: new Date().toISOString(), oldVersion, newVersion, oldPrompt, newPrompt, source: mode, results }
      setRuns(prev => [r, ...prev].slice(0, 100)); setLastRun(r); notify(needsGeneratedCase && mode === 'live' ? 'Gemini generated a test case and completed the comparison' : needsGeneratedCase ? 'Demo comparison completed with a starter test case' : mode === 'demo' ? 'Demo comparison completed' : 'Comparison completed')
      setTimeout(() => document.getElementById('comparison-results')?.scrollIntoView({ behavior: 'smooth' }), 50)
    } catch (e) { const message = e instanceof Error ? e.message : 'Comparison failed'; setRunError(message); notify(message) }
    finally { setRunning(false) }
  }
  // Ctrl/Cmd + Enter runs the comparison from anywhere on the New Comparison page.
  useEffect(() => {
    if (page !== 'New Comparison' || modal) return
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void runComparison() } }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  })

  const openRun = (r: Run) => navigate('Run History', r.id)
  const startNew = () => { setLastRun(null); setRunError(''); navigate('New Comparison') }
  const removeDemoRuns = () => ask('Remove all runs labelled as demo data? Your live runs stay.', () => {
    setRuns(prev => prev.filter(r => r.source !== 'demo'))
    setLastRun(prev => prev && prev.source === 'demo' ? null : prev)
    notify('Demo runs removed')
  })
  const clearHistory = () => ask('Remove all saved runs from this browser?', () => { setRuns([]); setLastRun(null); notify('Run history cleared') })

  const exportCases = () => {
    download('promptcheck-cases.csv', csv([['name', 'input', 'expected', 'category', 'enabled', 'rule', 'value'], ...(activeSuite?.cases || []).map(t => [t.name, t.input, t.expected, t.category, String(t.enabled), t.rule.type, t.rule.value])]))
    notify('CSV exported')
  }
  const importCases = async (file?: File) => {
    if (!file) return
    try {
      if (file.size > 1_000_000) throw new Error('CSV file is too large. Maximum size is 1 MB.')
      const rows = parseCsv((await file.text()).replace(/^\uFEFF/, ''))
      const header = rows.shift()?.map(s => s.trim().toLowerCase()) || []
      if (new Set(header).size !== header.length || header.some(h => !['name', 'input', 'expected', 'category', 'enabled', 'rule', 'value'].includes(h))) throw new Error('CSV has duplicate or unsupported columns.')
      if (!['name', 'input', 'rule', 'value'].every(h => header.includes(h))) throw new Error('CSV needs name, input, rule and value columns.')
      const imported = rows.map(row => {
        const get = (key: string) => row[header.indexOf(key)] || ''
        const type = get('rule') as Rule['type']
        if (row.length > header.length || get('name').length > 100 || get('input').length > 2000 || get('expected').length > 500 || get('category').length > 80 || get('value').length > 200 || !get('name').trim() || !get('input').trim() || !['contains', 'words', 'json'].includes(type) || (type === 'contains' && !get('value').trim()) || (type === 'words' && (!/^[1-9]\d*$/.test(get('value')) || Number(get('value')) > 99999)) || (get('enabled') && !['true', 'false'].includes(get('enabled').toLowerCase()))) throw new Error('Invalid case or field length in CSV.')
        return { id: uid(), name: get('name'), input: get('input'), expected: get('expected'), category: get('category') || 'General', enabled: get('enabled').toLowerCase() !== 'false', rule: { type, value: get('value') } }
      })
      if (!imported.length) throw new Error('CSV has no cases.')
      if (!activeSuite) throw new Error('Create a suite first.')
      setSuiteCases(prev => [...prev, ...imported]); notify(imported.length + ' cases imported')
    } catch (e) { notify(e instanceof Error ? e.message : 'Import failed') }
    if (fileInput.current) fileInput.current.value = ''
  }

  const addTemplate = (t: Template) => {
    setCases(prev => [...prev, makeCase(t.name, t.input, t.type, t.value, t.name, t.description)])
    setPicked(prev => prev.includes(t.name) ? prev : [...prev, t.name])
    startNew(); notify('Template added to comparison')
  }
  const removeTemplate = (t: Template) => {
    setCases(prev => prev.filter(c => c.name !== t.name || c.category !== t.name))
    setPicked(prev => prev.filter(n => n !== t.name)); notify('Template removed from comparison')
  }
  const createComparison = () => {
    const clear = () => { setOldPrompt(''); setNewPrompt(''); setCases([]); setName('Untitled comparison'); setOldVersion('Baseline'); setNewVersion('Candidate'); setPicked([]); startNew() }
    if (oldPrompt || newPrompt || cases.length) ask('Start a new comparison? Your current draft will be replaced. Saved runs will remain in history.', clear)
    else clear()
  }

  const heading = (title: string, desc: string, action?: ReactNode) => <div className="page-heading">
    <div>
      <div className="eyebrow"><span className="eyebrow-line"/>{title === 'Documentation' || title === 'Settings' ? 'RESOURCES' : 'WORKSPACE'}</div>
      <div className="heading-title"><h1>{title}</h1>{title === 'New comparison' && oldPrompt === oldSample && newPrompt === newSample && <span className="demo-tag">Demo data</span>}</div>
      <p>{desc}</p>
    </div>{action}
  </div>

  const caseProps = (target: Target) => ({
    onOpen: (t: TestCase) => openCase(target, t),
    onToggle: (t: TestCase) => toggleCase(target, t),
    onDuplicate: (t: TestCase) => duplicate(t, target),
    onDelete: (t: TestCase) => remove(t, target),
    onBulk: (action: BulkAction, ids: string[]) => bulkCases(target, action, ids),
  })
  const draftRows = cases.filter(t => matchesCase(t, caseQuery))
  const suiteRows = activeSuite ? activeSuite.cases.filter(t => matchesCase(t, query) && (category === 'All categories' || t.category === category)) : []
  const historyRows = runs.filter(r => (runSource === 'All sources' || r.source === runSource) && matchesRun(r, runQuery))
  const resultsCurrent = lastRun && lastRun.oldPrompt === oldPrompt && lastRun.newPrompt === newPrompt
    && lastRun.oldVersion === oldVersion && lastRun.newVersion === newVersion
    && JSON.stringify(lastRun.results.map(r => r.test)) === JSON.stringify(cases.filter(t => t.enabled))

  return <>
    <a className="skip-link" href={page === 'Home' ? '#landing-main' : '#main-content'} onClick={e => { e.preventDefault(); document.getElementById(page === 'Home' ? 'landing-main' : 'main-content')?.focus() }}>Skip to main content</a>
    {page === 'Home' ? <Landing session={session} onEnter={p => navigate(p)} onTryDemo={() => { setMode('demo'); navigate('New Comparison') }} onStart={() => { const named = profileName || Boolean(session && (session.user.user_metadata?.full_name || session.user.user_metadata?.name)); if (named) navigate('New Comparison'); else { setFieldValue(''); setModal('welcome') } }} onLogin={() => openAuth('Sign in')} onSignUp={() => openAuth('Sign up')} /> : <div className="app-shell">
    {mobileNav && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMobileNav(false)}/>}
    <aside className={'sidebar ' + (mobileNav ? 'mobile-open' : '')}>
      <div className="side-rail">
        <button type="button" className="rail-brand" onClick={() => navigate('Home')} title="Back to home" aria-label="PromptCheck home"><Logo/></button>
        <span className="rail-sep" aria-hidden="true"/>
        {([{ label: 'New Comparison', icon: 'compare' }, { label: 'Test Cases', icon: 'cases' }, { label: 'Run History', icon: 'history' }] as { label: Page; icon: string }[]).map(n => <button type="button" key={n.label} className={'rail-btn' + (page === n.label ? ' active' : '')} aria-label={n.label} title={n.label} onClick={() => navigate(n.label)}><Icon name={n.icon} size={17}/></button>)}
        <button type="button" className={'rail-btn rail-foot' + (page === 'Settings' ? ' active' : '')} aria-label="Settings" title="Settings" onClick={() => navigate('Settings')}><Icon name="settings" size={17}/></button>
      </div>
      <div className="side-body">
      <button type="button" className="brand" onClick={() => navigate('Home')} title="Back to home"><span>PromptCheck</span></button>
      <div className="workspace-wrap"><button type="button" className="workspace-picker" onClick={() => setMenu(menu === 'workspace' ? null : 'workspace')} aria-expanded={menu === 'workspace'} aria-haspopup="true"><span className="workspace-icon"><Icon name="terminal" size={18}/></span><span className="workspace-text"><strong>{workspace}</strong><small>{session ? 'Cloud workspace' : 'Personal workspace'}</small></span><Icon name="chevrons" size={15}/></button>
        {menu === 'workspace' && <div className="popover workspace-pop"><button type="button" onClick={() => { setFieldValue(workspace); setModal('profile'); setMenu(null) }}><Icon name="edit" size={15}/>Rename workspace</button><button type="button" onClick={() => { setMenu(null); navigate('Settings') }}><Icon name="settings" size={15}/>Workspace settings</button></div>}</div>
      <div className="nav-caption">WORKSPACE</div>
      <nav className="main-nav" aria-label="Main navigation">{nav.map(n => <button type="button" key={n.label} className={page === n.label ? 'active' : ''} aria-current={page === n.label ? 'page' : undefined} onClick={() => navigate(n.label)}><Icon name={n.icon}/><span>{n.label}</span>{page === n.label && <span className="active-indicator"/>}</button>)}</nav>
      <div className="nav-caption resources-caption">RESOURCES</div>
      <nav className="main-nav" aria-label="Resources">{resources.map(n => <button type="button" key={n.label} className={page === n.label ? 'active' : ''} aria-current={page === n.label ? 'page' : undefined} onClick={() => navigate(n.label)}><Icon name={n.icon}/><span>{n.label}</span>{page === n.label && <span className="active-indicator"/>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-note" title={session ? (syncState === 'error' ? 'Sync failed: ' + syncError : 'Suites and runs are saved to your cloud workspace') : 'Your workspace, suites and runs are saved'}><span className={'status-dot ' + (session ? (syncState === 'error' ? 'amber-dot' : syncState === 'saved' ? 'green-dot' : 'violet-dot') : 'green-dot')}/><span>{session ? (syncState === 'error' ? 'Sync failed · changes not saved' : syncState === 'saved' ? 'Saved to cloud' : 'Saving changes…') : 'Workspace saved'}</span></div>
        <button type="button" className="profile-button" onClick={() => setMenu(menu === 'profile' ? null : 'profile')} aria-expanded={menu === 'profile'} aria-haspopup="true"><span className="avatar">{userInitials}</span><span className="profile-text"><strong>{userLabel}</strong><small>{session ? 'Signed in' : 'Sign in to sync'}</small></span><Icon name="chevrons" size={15}/></button>
        {menu === 'profile' && <div className="popover profile-pop">{session ? <><span className="popover-note">{session.user.email}</span><button type="button" onClick={() => void doSignOut()}><Icon name="user" size={16}/>Sign out</button></> : <button type="button" onClick={() => openAuth('Sign in')}><Icon name="user" size={16}/>Sign in</button>}<button type="button" onClick={() => { setMenu(null); navigate('Settings') }}><Icon name="settings" size={16}/>Account settings</button></div>}</div>
      </div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><div className="breadcrumbs"><button type="button" className="mobile-menu icon-btn" aria-label="Open navigation" title="Open navigation" onClick={() => setMobileNav(true)}><Icon name="grid"/></button><Icon name="terminal" size={16}/><span>Workspace</span><Icon name="right" size={14}/><strong>{page}</strong></div>
        <div className="top-actions"><span className="usage" title="Number of saved runs"><Icon name="bolt" size={15}/>{runs.length} runs</span><button type="button" className="icon-btn theme-btn" aria-label="Toggle color theme" title="Toggle color theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18}/></button>
          <div className="top-profile"><button type="button" className="avatar mini" aria-label="Open profile menu" aria-expanded={menu === 'topProfile'} aria-haspopup="true" onClick={() => setMenu(menu === 'topProfile' ? null : 'topProfile')}>{userInitials}</button>{menu === 'topProfile' && <div className="popover top-pop">{session ? <><span className="popover-note">{session.user.email}</span><button type="button" onClick={() => void doSignOut()}><Icon name="user" size={15}/>Sign out</button></> : <button type="button" onClick={() => openAuth('Sign in')}><Icon name="user" size={15}/>Sign in</button>}<button type="button" onClick={() => { setMenu(null); navigate('Settings') }}><Icon name="settings" size={15}/>Settings</button></div>}</div></div>
      </header>
      <main id="main-content" tabIndex={-1} className="content">
        <div className="page-anim" key={page + '|' + (openedRunId || '')}>
        {page === 'New Comparison' && <>
          {heading('New comparison', 'Compare prompt versions against the same test cases.', <Button kind={'primary' + (resultsCurrent ? ' complete' : '')} disabled={running} title={mode === 'live' && !session ? 'Sign in to run live comparisons' : 'Run the comparison (Ctrl/⌘ + Enter)'} onClick={() => void runComparison()}><Icon name={running ? 'clock' : resultsCurrent ? 'check' : 'play'} size={17}/>{running ? 'Running…' : resultsCurrent ? 'Completed · Run again' : 'Run comparison'}</Button>)}
          <div className="comparison-meta"><label>Comparison name<input aria-label="Comparison name" value={name} maxLength={100} onChange={e => setName(e.target.value)}/></label><label>Execution mode<select value={mode} onChange={e => { setMode(e.target.value as 'demo' | 'live'); setRunError('') }}><option value="demo">Demo with sample responses</option><option value="live">Live AI comparison</option></select></label><span className="mode-note"><Icon name="info" size={15}/>{mode === 'demo' ? 'Sample responses · no model call' : !session ? 'Sign in to run live comparisons' : configured ? 'Live AI · up to 20 runs per day' : 'Live comparisons are temporarily unavailable'}</span></div>
          {mode === 'live' && <div className="demo-banner live-note" role="note"><Icon name="info" size={16}/><span><strong>Live run.</strong> Prompts and test inputs are sent to Google Gemini. On the free tier, Google may use data to improve its products. Do not enter confidential information.{!configured && ' This server is not configured for live runs yet.'}{!session && ' Sign in is required to run live comparisons. The server counts a daily limit for each account.'}{!session && supabaseReady && <button type="button" className="text-btn banner-action" onClick={() => openAuth('Sign in')}>Sign in</button>}</span></div>}
          <section className="section"><div className="section-head"><div><h2>Prompt versions</h2><p>Baseline is the existing behavior; candidate is the proposed change.</p></div><span className="view-label"><Icon name="grid" size={15}/>Side by side</span></div>
            <div className="editors"><Editor title="Baseline prompt" version={oldVersion} setVersion={setOldVersion} value={oldPrompt} setValue={setOldPrompt} notify={notify}/><Editor title="Candidate prompt" version={newVersion} setVersion={setNewVersion} value={newPrompt} setValue={setNewPrompt} notify={notify}/></div>
          </section>
          <section className="section"><div className="section-head"><div className="heading-inline"><h2>Test cases</h2><span className="count">{cases.length}</span><p>Run the same inputs against both versions.</p></div><Button onClick={() => openCase('draft')}><Icon name="plus" size={16}/>Add case</Button></div>
            {cases.length ? <>
              <div className="case-tools"><label className="search-field"><Icon name="search" size={15}/><input aria-label="Search test cases in this comparison" placeholder="Search test cases…" value={caseQuery} onChange={e => setCaseQuery(e.target.value)}/></label><span className="subtle">{caseQuery ? draftRows.length + ' of ' + cases.length + ' cases' : 'Select cases for bulk actions'}</span></div>
              {draftRows.length ? <CaseTable rows={draftRows} {...caseProps('draft')}/> : <Empty icon="cases" title="No matching test cases" text="Try a different search." action={<Button onClick={() => setCaseQuery('')}>Clear search</Button>}/>}
            </> : <Empty icon="cases" title="No test cases yet" text="Add a case to start comparing your prompts." action={<Button kind="primary" onClick={() => openCase('draft')}><Icon name="plus" size={16}/>Add case</Button>}/>}
            <div className="table-foot"><span><span className="status-dot violet-dot"/>{cases.filter(t => t.enabled).length} enabled</span><button type="button" className="text-btn" onClick={() => { if (!suites.length) { navigate('Test Cases'); notify('Create a suite first'); return } setModal('choose') }}>Add from suite <Icon name="right" size={13}/></button></div>
          </section>
          {!running && runError && <section className="section"><div className="error-box" role="alert"><Icon name="info" size={17}/><div><strong>Comparison failed</strong><p>{runError}</p></div><Button onClick={() => void runComparison()}>Try again</Button></div></section>}
          {running && <section className="section"><div className="section-head"><div><h2>Comparison results</h2><p>{mode === 'demo' ? 'Demo mode · Illustrative responses' : 'Live Gemini execution'}</p></div></div><ResultsSkeleton/></section>}
          {!running && lastRun && <section id="comparison-results" className="section"><div className="section-head"><div><h2>Comparison results</h2><p>{lastRun.source === 'demo' ? 'Demo data · Illustrative responses' : 'Live Gemini execution'}</p></div></div>{!resultsCurrent && <div className="demo-banner"><Icon name="info" size={16}/>Draft changed. Run again to update these results.</div>}<ResultsView key={lastRun.id} run={lastRun} notify={notify}/></section>}
        </>}

        {page === 'Dashboard' && <>
          {heading('Dashboard', 'Catch prompt regressions before your users do.', <Button kind="primary" onClick={createComparison}><Icon name="plus" size={17}/>New comparison</Button>)}
          <div className="demo-banner"><Icon name="info" size={17}/><span><strong>{demoRuns ? 'Demo data.' : 'Saved run data.'}</strong> {runs.length ? 'Dashboard metrics include ' + runs.length + ' saved ' + (runs.length === 1 ? 'run' : 'runs') + (demoRuns ? ', including ' + demoRuns + ' labelled demo ' + (demoRuns === 1 ? 'run' : 'runs') + '.' : '.') : 'No runs yet. Add a comparison to see metrics here.'}</span>{demoRuns > 0 && <button type="button" className="text-btn banner-action" title="Remove runs that use illustrative fixtures" onClick={removeDemoRuns}>Remove demo runs</button>}</div>
          <div className="stats-grid dashboard-stats">{[
            ['Total comparison runs', runs.length, 'history'], ['Average pass rate', (runs.length ? Math.round(runs.reduce((s, r) => s + rate(r.results, 'newPass'), 0) / runs.length) : 0) + '%', 'check'],
            ['Avg. response time', (() => { const times = runs.flatMap(r => r.results.flatMap(x => [x.old.ms, x.next.ms])).filter((n): n is number => n !== undefined); return times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) + ' ms' : '—' })(), 'clock'],
            ['Total regressions', runs.reduce((s, r) => s + r.results.filter(x => x.oldPass && !x.newPass).length, 0), 'compare'],
          ].map(([label, value, icon]) => <div className="stat" key={label}><span><Icon name={String(icon)} size={16}/>{label}</span><strong>{value}</strong></div>)}</div>
          <RunInsights runs={runs}/>
          <section className="section"><div className="section-head"><h2>Recent comparisons</h2><Button onClick={() => navigate('Run History')}>View history <Icon name="right" size={15}/></Button></div><RunTable runs={runs.slice(0, 6)} open={openRun}/></section>
          <section className="section"><div className="section-head"><h2>Recent activity</h2></div><div className="activity-list">{runs.slice(0, 4).map(r => <button type="button" key={r.id} onClick={() => openRun(r)}><span className="small-icon"><Icon name="history" size={16}/></span><span>Comparison completed · {r.name}<small>{formatDate(r.date)} · {r.source === 'demo' ? 'Demo data' : 'Live run'}</small></span></button>)}{!runs.length && <Empty icon="history" title="No activity yet" text="Completed comparisons will appear here."/>}</div></section>
        </>}

        {page === 'Run History' && (openedRun ? <>
          <button type="button" className="back-link" onClick={() => navigate('Run History')}>← Back to run history</button>
          {heading(openedRun.name, formatDate(openedRun.date) + ' · ' + (openedRun.source === 'demo' ? 'Demo data · Illustrative responses' : 'Live Gemini run'), <Button onClick={() => { setOldPrompt(openedRun.oldPrompt); setNewPrompt(openedRun.newPrompt); setOldVersion(openedRun.oldVersion); setNewVersion(openedRun.newVersion); setCases(openedRun.results.map(r => ({ ...r.test, id: uid() }))); setName(openedRun.name); startNew() }}><Icon name="copy" size={16}/>Reuse comparison</Button>)}
          <ResultsView key={openedRun.id} run={openedRun} notify={notify}/>
        </> : <>
          {heading('Run history', 'Inspect saved comparisons and their results.')}
          {runs.length > 0 && <div className="toolbar"><label className="search-field"><Icon name="search" size={16}/><input aria-label="Search run history" placeholder="Search comparisons…" value={runQuery} onChange={e => setRunQuery(e.target.value)}/></label><select aria-label="Filter by run source" value={runSource} onChange={e => setRunSource(e.target.value as typeof runSource)}><option>All sources</option><option value="live">Live Gemini</option><option value="demo">Demo data</option></select></div>}
          {runs.length === 0 ? <Empty icon="history" title="No previous runs" text="Run a comparison to see its results here." action={<Button kind="primary" onClick={() => navigate('New Comparison')}><Icon name="play" size={15}/>New comparison</Button>}/> : historyRows.length ? <RunTable runs={historyRows} open={openRun}/> : <Empty icon="history" title="No runs match these filters" text="Try a different search or source." action={<Button onClick={() => { setRunQuery(''); setRunSource('All sources') }}>Clear filters</Button>}/>}
        </>)}

        {page === 'Test Cases' && <>
          {heading('Test cases', 'Organize reusable test suites and validation rules.', <Button kind="primary" onClick={() => { setFieldValue(''); setModal('suite') }}><Icon name="plus" size={16}/>New suite</Button>)}
          <div className="toolbar"><label className="search-field"><Icon name="search" size={16}/><input aria-label="Search test cases" placeholder="Search test cases…" value={query} onChange={e => setQuery(e.target.value)}/></label>
            <select aria-label="Select suite" value={suiteId} onChange={e => { setSuiteId(e.target.value); setCategory('All categories') }}>{!suites.length && <option value="">No suites</option>}{suites.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}</select>
            <select aria-label="Filter category" value={category} onChange={e => setCategory(e.target.value)} disabled={!activeSuite}>{['All categories', ...new Set(activeSuite?.cases.map(t => t.category) || [])].map(c => <option key={c}>{c}</option>)}</select>
          </div>
          <div className="section-head"><h2>{activeSuite?.name || 'Test suite'}</h2><div className="button-group"><Button disabled={!activeSuite} onClick={() => fileInput.current?.click()}><Icon name="upload" size={15}/>Import CSV</Button><input ref={fileInput} type="file" accept=".csv,text/csv" hidden onChange={e => void importCases(e.target.files?.[0])}/><Button disabled={!activeSuite || !activeSuite.cases.length} onClick={exportCases}><Icon name="download" size={15}/>Export CSV</Button><Button disabled={!activeSuite} onClick={() => openCase('suite')}><Icon name="plus" size={15}/>Add case</Button></div></div>
          {!activeSuite ? <Empty icon="layers" title="No test suites yet" text="Create a test suite to organise reusable test cases." action={<Button kind="primary" onClick={() => { setFieldValue(''); setModal('suite') }}><Icon name="plus" size={16}/>New suite</Button>}/> : !activeSuite.cases.length ? <Empty icon="cases" title="No saved test cases" text="Add a test case, import a CSV or load cases from a template." action={<Button onClick={() => openCase('suite')}><Icon name="plus" size={15}/>Add case</Button>}/> : suiteRows.length ? <CaseTable rows={suiteRows} {...caseProps('suite')}/> : <Empty icon="cases" title="No matching test cases" text="Try a different search or category." action={<Button onClick={() => { setQuery(''); setCategory('All categories') }}>Clear filters</Button>}/>}
          {activeSuite && activeSuite.cases.length > 0 && <div className="toolbar-summary subtle">{suiteRows.length} of {activeSuite.cases.length} cases shown</div>}
          {activeSuite && <div className="button-group lower-actions"><Button onClick={() => { setCases(activeSuite.cases.map(t => ({ ...t, id: uid() }))); startNew(); notify('Suite loaded into comparison') }}>Use suite in comparison <Icon name="right" size={15}/></Button><Button kind="danger" onClick={() => ask('Delete “' + activeSuite.name + '” and its ' + activeSuite.cases.length + ' cases?', () => { setSuites(prev => prev.filter(s => s.id !== suiteId)); setSuiteId(suites.find(s => s.id !== suiteId)?.id || ''); notify('Suite deleted') })}>Delete suite</Button></div>}
        </>}

        {page === 'Templates' && <>
          {heading('Templates', 'Start with a reusable test case for a common workflow.')}
          <section className="section template-picked"><div className="section-head"><div className="heading-inline"><h2>Selected templates</h2><span className="count">{picked.length}</span><p>Each selected template adds one test case to your comparison draft.</p></div></div>
            {picked.length ? <div className="picked-list">{picked.map(name => { const t = templates.find(x => x.name === name); if (!t) return null; return <span className="rule-chip picked-chip" key={name}><Icon name="check" size={13}/>{name}<button type="button" className="icon-btn" aria-label={'Remove ' + name} title="Remove from comparison" onClick={() => removeTemplate(t)}><Icon name="close" size={13}/></button></span> })}</div>
              : <Empty icon="layers" title="No templates selected" text="Pick a template below to add a ready-made test case to your draft."/>}</section>
          <section className="section"><div className="section-head"><h2>Available templates</h2></div>
            <div className="template-grid">{templates.map(t => <div className="template-card" key={t.name}><span className="template-icon"><Icon name="layers" size={20}/></span><h2>{t.name}</h2><p>{t.description}</p><span className="template-rule"><Icon name={t.type === 'json' ? 'code' : t.type === 'words' ? 'file' : 'check'} size={13}/>{t.type === 'json' ? 'Valid JSON' : t.type === 'words' ? 'Max ' + t.value + ' words' : 'Contains “' + t.value + '”'}</span><Button onClick={() => addTemplate(t)}>{picked.includes(t.name) ? 'Add another case' : 'Use template'} <Icon name="right" size={15}/></Button></div>)}</div></section>
        </>}

        {page === 'Documentation' && <>
          {heading('Documentation', 'A guide to testing prompts with PromptCheck.')}
          <div className="prose-panel">
            <h2>Getting started</h2><p>Open New Comparison, enter a baseline prompt and a candidate prompt, and add test cases. Each enabled case is evaluated against both versions.</p>
            <h2>Validation rules</h2><p><strong>Contains</strong> checks for required text without case sensitivity. <strong>Max words</strong> counts the words in the response. <strong>Valid JSON</strong> checks whether the whole response can be parsed as JSON.</p>
            <h2>Reading results</h2><p>The overview shows old and new pass rates and counts of improved, regressed and unchanged cases. <strong>WHAT BROKE?</strong> lists each case that passed on the old prompt and failed on the new one, with the reason. Open any row to read both responses, their validation details and the response time.</p>
            <h2>Demo and live runs</h2><p>Demo mode uses sample responses so you can explore without making an AI request. Demo results are labelled <strong>Demo data</strong>. Live AI comparisons require sign-in, support up to 10 enabled test cases, and are limited to 20 runs per account each day. Live runs send your prompts and test inputs to Google Gemini.</p>
            <h2>Data and privacy</h2><p>Live runs send your prompts and test inputs to Google Gemini. On the Google free tier, Google may use that data to improve its products. Do not enter private or confidential information. Your account credentials and AI access key are not shown in the app.</p>
            <h2>Saved data</h2><p>{session ? 'Suites and runs are saved to your cloud workspace. Drafts and preferences are also cached in this browser.' : 'Drafts, suites and up to 100 runs are stored in this browser only. Sign in with Google to sync suites and runs across devices.'} Export test cases as CSV to move them between workspaces.</p>
            <h2>Keyboard shortcuts</h2><p><code>Ctrl/⌘ + Enter</code> runs the comparison. <code>Tab</code> indents inside a prompt editor. <code>Esc</code> closes dialogs and menus.</p>
          </div>
        </>}

        {page === 'Settings' && <>
          {heading('Settings', session ? 'Manage your cloud workspace and integration preferences.' : 'Manage your workspace and integration preferences.')}
          <div className="prose-panel settings-panel">
            <h2>Workspace</h2><p>{workspace}</p><Button onClick={() => { setFieldValue(workspace); setModal('profile') }}><Icon name="edit" size={15}/>Rename workspace</Button>
            <h2>Appearance</h2><p>The theme preference is saved in this browser.</p><Button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15}/>Switch to {theme === 'dark' ? 'light' : 'dark'} theme</Button>
            <h2>Live AI comparisons</h2>
            <p>Availability: <strong className={configured ? 'ok-text' : 'warn-text'}>{configured ? 'Ready' : 'Temporarily unavailable'}</strong>. Signed-in accounts can run up to 20 comparisons each day, with up to 10 test cases per run. Live runs send prompts and test inputs to Google Gemini. On Google’s free tier, Google may use that data to improve its products. Do not enter private or confidential information.</p>
            <Button onClick={() => navigate('Documentation')}>How live comparisons work</Button>
            <h2>Authentication</h2>
            {!supabaseReady ? <><p>Cloud sign-in is not available right now. You can still explore with the sample workspace saved in this browser.</p><Button onClick={() => navigate('Documentation')}>Read the getting started guide</Button></>
              : session ? <><p>Signed in as <strong>{session.user.email}</strong>.</p><p>Cloud workspace: <strong className={syncState === 'error' ? 'warn-text' : 'ok-text'}>{syncState === 'error' ? 'Sync failed' : syncState === 'saving' ? 'Saving…' : 'Saved'}</strong>{syncState === 'error' && ' · ' + syncError}</p><Button onClick={() => void doSignOut()}><Icon name="user" size={15}/>Sign out</Button></>
              : <><p>Sign in with Google to sync workspaces, suites and runs across devices. Without sign-in, your data stays in this browser.</p><Button kind="primary" onClick={() => openAuth('Sign in')}><Icon name="user" size={15}/>Sign in with Google</Button></>}
            <h2>Local data</h2><p>Drafts and preferences are saved on this device. {session ? 'Suites and runs also sync to your cloud workspace.' : 'Sign in to sync suites and runs across devices.'} Clearing history here also deletes those runs from the cloud workspace.</p>
            <div className="button-group"><Button kind="danger" disabled={!runs.length} onClick={clearHistory}>Clear run history</Button><Button disabled={!demoRuns} onClick={removeDemoRuns}>Remove demo runs</Button></div>
          </div>
        </>}
        </div>
      </main>
    </div>
    </div>}

    {modal === 'case' && <CaseForm initial={editing} save={saveCase} close={() => setModal(null)}/>}
    {modal === 'choose' && <Modal title="Add cases from a suite" close={() => setModal(null)}><div className="form">{suites.length ? suites.map(s => <Button key={s.id} disabled={!s.cases.length} title={s.cases.length ? 'Add all cases in this suite to the comparison' : 'This suite has no cases'} onClick={() => { setCases(prev => [...prev, ...s.cases.map(t => ({ ...t, id: uid() }))]); setModal(null); notify(s.cases.length + ' cases added') }}>{s.name} · {s.cases.length} {s.cases.length === 1 ? 'case' : 'cases'}</Button>) : <p className="subtle">No test suites yet. Create one on the Test Cases page.</p>}</div></Modal>}
    {(modal === 'suite' || modal === 'profile') && <Modal title={modal === 'suite' ? 'Create test suite' : 'Rename workspace'} close={() => setModal(null)}><form className="form" onSubmit={e => { e.preventDefault(); if (!fieldValue.trim()) return; if (modal === 'suite') { const s: Suite = { id: uid(), name: fieldValue.trim(), cases: [] }; setSuites(prev => [...prev, s]); setSuiteId(s.id); notify('Suite created') } else { setWorkspace(fieldValue.trim()); notify('Workspace updated') } setModal(null) }}><label>Name<input autoFocus required maxLength={60} value={fieldValue} onChange={e => setFieldValue(e.target.value)} placeholder={modal === 'suite' ? 'e.g. Billing questions' : 'Workspace name'}/></label><div className="modal-actions"><Button onClick={() => setModal(null)}>Cancel</Button><button className="btn primary" type="submit">Save</button></div></form></Modal>}
    {modal === 'confirm' && confirm && <Modal title="Confirm action" close={() => setModal(null)}><div className="form"><p>{confirm.text}</p><div className="modal-actions"><Button onClick={() => setModal(null)}>Cancel</Button><Button kind="danger" onClick={() => { confirm.action(); setModal(null) }}>Confirm</Button></div></div></Modal>}
    {modal === 'welcome' && <Modal title="What should we call you?" close={() => setModal(null)}>
      <form className="form" onSubmit={e => { e.preventDefault(); const value = fieldValue.trim(); if (!value) return; setProfileName(value); if (workspace === 'My workspace') setWorkspace(value + "'s workspace"); setModal(null); notify('Welcome, ' + value); navigate('New Comparison') }}>
        <p className="form-hint">We show this name in the workspace and on your avatar. You can rename the workspace later in Settings.</p>
        <label>Your name<input autoFocus required maxLength={60} value={fieldValue} onChange={e => setFieldValue(e.target.value)} placeholder="e.g. Alex"/></label>
        <div className="modal-actions"><Button onClick={() => { setModal(null); navigate('New Comparison') }}>Skip</Button><button className="btn primary" type="submit">Continue</button></div>
      </form>
    </Modal>}
    {modal === 'auth' && <Modal title={session ? 'Account' : authMode} close={closeAuth}>
      <div className="form">
        {session ? <>
          <div className="auth-account"><strong>{session.user.email}</strong><small>{syncState === 'error' ? 'Sync failed: ' + syncError : syncState === 'saving' ? 'Saving to your workspace…' : 'Signed in · workspace saved'}</small></div>
          <Button kind="danger" onClick={() => { setModal(null); void doSignOut() }}>Sign out</Button>
        </> : !supabaseReady ? <>
          <p className="demo-banner">Cloud sign-in is not available right now. You can still explore the sample workspace in demo mode.</p>
          <Button onClick={closeAuth}>Continue in demo mode</Button>
        </> : <>
          <button type="button" className="btn primary" disabled={authBusy} onClick={() => void googleAuth()}><Icon name="user" size={16}/>{authBusy ? 'Opening Google…' : 'Continue with Google'}</button>
          <div className="auth-divider">or use email</div>
          <form className="form auth-form" onSubmit={e => { e.preventDefault(); void emailAuth() }}>
            <label>Email<input required type="email" autoComplete="email" placeholder="you@example.com" value={authEmail} onChange={e => setAuthEmail(e.target.value)}/></label>
            {authMode !== 'Forgot password' && <label>Password<input required type="password" minLength={6} autoComplete={authMode === 'Sign up' ? 'new-password' : 'current-password'} placeholder="At least 6 characters" value={authPassword} onChange={e => setAuthPassword(e.target.value)}/></label>}
            {authError && <p className="auth-error" role="alert">{authError}</p>}
            {authInfo && <p className="auth-info" role="status">{authInfo}</p>}
            <button className="btn primary" type="submit" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode}</button>
          </form>
          <div className="button-group">{['Sign in', 'Sign up', 'Forgot password'].filter(x => x !== authMode).map(x => <button type="button" className="text-btn" key={x} onClick={() => { setAuthMode(x); setAuthError(''); setAuthInfo('') }}>{x}</button>)}</div>
          <p className="form-hint">Your suites and runs are saved to your private workspace.</p>
        </>}
      </div>
    </Modal>}
    {toast && <div className="toast" role="status"><Icon name="info" size={17}/>{toast}</div>}
  </>
}

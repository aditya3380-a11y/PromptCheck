import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './ui'
import type { Session } from './supabase'

type AppPage = 'Dashboard' | 'New Comparison' | 'Test Cases' | 'Run History' | 'Templates' | 'Documentation' | 'Settings'
type LandingProps = {
  session: Session | null
  onEnter: (page: AppPage) => void
  onTryDemo: () => void
  onStart: () => void
  onLogin: () => void
  onSignUp: () => void
}

type TabId = 'compare' | 'cases' | 'results'
const TABS: { id: TabId; label: string; icon: string; tone: string }[] = [
  { id: 'compare', label: 'Prompt Comparison', icon: 'compare', tone: 'lp-tone-orange' },
  { id: 'cases', label: 'Test Suites', icon: 'cases', tone: 'lp-tone-green' },
  { id: 'results', label: 'Regression Reports', icon: 'history', tone: 'lp-tone-violet' },
]

function Mark({ size = 26 }: { size?: number }) {
  return <span className="lp-mark" style={{ width: size, height: size, borderRadius: size * 0.28 }}><svg viewBox="0 0 24 24" width={size * 0.68} height={size * 0.68} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 5H5v14h3M16 5h3v14h-3"/><path d="m9 12 2.4 2.4L15 9.6"/></svg></span>
}

function Reveal({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') { setShown(true); return }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { setShown(true); io.disconnect() }
    }, { threshold: 0.12, rootMargin: '0px 0px -36px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return <div ref={ref} className={'lp-reveal ' + (shown ? 'lp-in ' : '') + className} style={{ transitionDelay: delay + 'ms' }}>{children}</div>
}

function Counter({ to, suffix = '' }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [value, setValue] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    const run = () => {
      if (reduce) { setValue(to); return }
      const start = performance.now()
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / 1100)
        const eased = 1 - Math.pow(1 - p, 3)
        setValue(Math.round(to * eased))
        if (p < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }
    if (typeof IntersectionObserver === 'undefined') { run(); return }
    const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) { io.disconnect(); run() } }, { threshold: 0.4 })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [to])
  return <span ref={ref}>{value.toLocaleString('en-US')}{suffix}</span>
}

// Dotted globe with slow rotation and orange markers. It draws one static frame when reduced motion is requested.
function Globe() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const size = 560
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = size * dpr; canvas.height = size * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const R = 205, cx = size / 2, cy = size / 2
    // Rough land areas as [latitude, longitude, latitude radius, longitude radius] in degrees.
    const land: [number, number, number, number][] = [
      [48, -100, 21, 34], [32, -96, 12, 17], [62, -152, 9, 18], [72, -40, 8, 12], [22, -100, 7, 9],
      [-14, -60, 18, 12], [-36, -66, 12, 7],
      [50, 14, 11, 19], [62, 20, 8, 12],
      [8, 20, 21, 15], [-18, 26, 12, 9], [24, 14, 9, 16],
      [50, 88, 24, 52], [26, 80, 13, 17], [14, 102, 9, 13], [38, 128, 8, 9], [62, 120, 10, 26],
      [-25, 134, 9, 14], [-42, 172, 5, 5],
    ]
    const isLand = (lat: number, lon: number) => land.some(([la, lo, rla, rlo]) => {
      const dLat = (lat - la) / rla
      let dLon = ((lon - lo + 540) % 360) - 180
      dLon /= rlo
      return dLat * dLat + dLon * dLon <= 1
    })
    const markers: [number, number][] = [[36, 10], [1, 22], [50, 90], [40, -100], [-24, 134]]
    let raf = 0
    const draw = (t: number) => {
      ctx.clearRect(0, 0, size, size)
      const shade = ctx.createRadialGradient(cx - 80, cy - 90, 20, cx, cy, R)
      shade.addColorStop(0, '#ffffff'); shade.addColorStop(0.72, '#f5f5f6'); shade.addColorStop(1, '#e9e9ed')
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = shade; ctx.fill()
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R - 1, 0, Math.PI * 2); ctx.clip()
      const spin = (t / 1000) * 0.2
      const step = 4
      for (let lat = -78; lat <= 82; lat += step) {
        const phi = lat * Math.PI / 180
        const ring = Math.cos(phi) * R
        const y = cy - Math.sin(phi) * R
        for (let base = 0; base < 360; base += step) {
          const lonDeg = base + (spin * 180) / Math.PI
          if (!isLand(lat - 1.5, lonDeg)) continue
          const theta = (base * Math.PI / 180) + spin
          const z = Math.cos(theta) * Math.cos(phi)
          if (z < 0.02) continue
          const alpha = 0.22 + z * 0.56
          ctx.beginPath(); ctx.arc(cx + Math.sin(theta) * ring, y, 1.3 + z * 0.7, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(57,58,70,' + alpha.toFixed(3) + ')'; ctx.fill()
        }
      }
      markers.forEach(([lat, lon], i) => {
        const phi = lat * Math.PI / 180
        const lam = lon * Math.PI / 180 - spin
        const z = Math.cos(lam) * Math.cos(phi)
        if (z < 0.05) return
        const x = cx + Math.sin(lam) * Math.cos(phi) * R
        const y = cy - Math.sin(phi) * R
        const pulse = (Math.sin(t / 650 + i * 1.6) + 1) / 2
        ctx.beginPath(); ctx.arc(x, y, 7 + pulse * 9, 0, Math.PI * 2); ctx.fillStyle = 'rgba(249,115,22,' + (0.1 + (1 - pulse) * 0.14).toFixed(3) + ')'; ctx.fill()
        ctx.beginPath(); ctx.arc(x, y, 3.2, 0, Math.PI * 2); ctx.fillStyle = '#f97316'; ctx.fill()
      })
      ctx.restore()
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(24,24,32,0.07)'; ctx.stroke()
      if (!reduce) raf = requestAnimationFrame(draw)
    }
    if (reduce) draw(1800); else raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <canvas ref={ref} className="lp-globe" aria-hidden="true" />
}

const MOCK_CASES = [
  { name: 'Refund eligibility', rule: 'Contains “14 days”', tone: 'violet', state: 'new-fail' },
  { name: 'Delayed order', rule: 'Contains “order number”', tone: 'violet', state: 'pass' },
  { name: 'Password reset', rule: 'Max 50 words', tone: 'green', state: 'pass' },
]

function ComparePanel() {
  return <div className="lp-panel">
    <div className="lp-mock-meta"><span className="lp-chip">Demo mode</span><span className="lp-mock-name">Customer support assistant</span><span className="lp-mock-cta">Run comparison</span></div>
    <div className="lp-editors">
      <div className="lp-editor">
        <div className="lp-editor-head"><strong>Old prompt</strong><span>v1.2</span></div>
        <pre>You are a helpful customer support assistant for Acme. Respond clearly and concisely.</pre>
        <p>For refund requests, mention the 14 days return window.</p>
        <small>2,214 chars</small>
      </div>
      <div className="lp-editor">
        <div className="lp-editor-head"><strong>New prompt</strong><span>v1.3</span></div>
        <pre>You are a friendly customer support assistant for Acme. Be empathetic and provide helpful next steps.</pre>
        <p>For refunds, refer customers to our return policy.</p>
        <small>2,318 chars</small>
      </div>
    </div>
    <div className="lp-mock-rowhead"><strong>Test cases</strong><span>3 enabled</span></div>
    <div className="lp-mock-rows">
      {MOCK_CASES.map(c => <div className="lp-mock-row" key={c.name}>
        <span className="lp-mock-dot" />
        <strong>{c.name}</strong>
        <span className={'lp-rule ' + c.tone}>{c.rule}</span>
        <span className={'lp-res ' + (c.state === 'pass' ? 'ok' : 'bad')}>{c.state === 'pass' ? 'Passed' : 'Regressed'}</span>
      </div>)}
    </div>
    <div className="lp-mock-summary"><span>Old pass rate <strong>100%</strong></span><span className="lp-arrow">→</span><span>New pass rate <strong className="bad-text">67%</strong></span><span className="lp-res bad">1 regression</span></div>
  </div>
}

function CasesPanel() {
  return <div className="lp-panel">
    <div className="lp-mock-meta"><span className="lp-chip">Customer support</span><span className="lp-mock-name">4 cases · 3 enabled</span><span className="lp-mock-cta">Add case</span></div>
    <div className="lp-mock-rows lp-mock-rows-tall">
      {[...MOCK_CASES, { name: 'Valid JSON reply', rule: 'Valid JSON', tone: 'amber', state: 'pass' as const }].map((c, i) => <div className="lp-mock-row" key={c.name}>
        <span className={'lp-toggle ' + (i === 3 ? '' : 'on')} />
        <strong>{c.name}</strong>
        <span className="lp-mock-input">{['Can I get a refund for an item I bought last week?', 'My order was due yesterday. Where is it?', 'I forgot my password. How do I get back in?', 'Return the order summary as JSON.'][i]}</span>
        <span className={'lp-rule ' + c.tone}>{c.rule}</span>
      </div>)}
    </div>
    <div className="lp-mock-summary"><span>Suites: Customer support, Billing, Onboarding</span><span className="lp-res ok">Saved to workspace</span></div>
  </div>
}

function ResultsPanel() {
  return <div className="lp-panel">
    <div className="lp-stats">
      <div><small>Old prompt</small><strong>100%</strong><span>3 of 3 passed</span></div>
      <div><small>New prompt</small><strong className="bad-text">67%</strong><span>2 of 3 passed</span></div>
      <div><small>Regressions</small><strong className="bad-text">1</strong><span>passed before, fails now</span></div>
    </div>
    <div className="lp-broke">
      <div className="lp-broke-head"><strong>WHAT BROKE?</strong><span>1 regression</span></div>
      <div className="lp-broke-row">
        <span className="lp-broke-x">!</span>
        <div><strong>Refund eligibility</strong><p>Input: “Can I get a refund for an item I bought last week?”</p></div>
        <span className="lp-res bad">Missing “14 days”</span>
      </div>
      <div className="lp-broke-row pass">
        <span className="lp-broke-ok">✓</span>
        <div><strong>Delayed order</strong><p>Passed on both versions · Contains “order number”</p></div>
        <span className="lp-res ok">Passed</span>
      </div>
    </div>
    <div className="lp-mock-summary"><span>Run saved to history</span><span className="lp-res ok">2 unchanged</span></div>
  </div>
}

function MockApp({ tab }: { tab: TabId }) {
  const titles: Record<TabId, string> = { compare: 'New comparison', cases: 'Test cases', results: 'Run history' }
  return <div className="lp-app">
    <div className="lp-app-rail">
      <Mark size={22} />
      <span className="lp-rail-btn active"><Icon name="compare" size={12} /></span>
      <span className="lp-rail-btn"><Icon name="cases" size={12} /></span>
      <span className="lp-rail-btn"><Icon name="history" size={12} /></span>
    </div>
    <aside className="lp-app-side">
      <strong className="lp-app-brand">PromptCheck</strong>
      <small>WORKSPACE</small>
      {[{ label: 'New comparison', tab: 'compare' }, { label: 'Test cases', tab: 'cases' }, { label: 'Run history', tab: 'results' }].map(n =>
        <span key={n.label} className={'lp-side-link ' + (n.tab === tab ? 'active' : '')}><Icon name={n.tab === 'compare' ? 'compare' : n.tab === 'cases' ? 'cases' : 'history'} size={12} />{n.label}</span>
      )}
      <span className="lp-side-link"><Icon name="layers" size={12} />Templates</span>
      <small>RESOURCES</small>
      <span className="lp-side-link"><Icon name="book" size={12} />Documentation</span>
      <span className="lp-side-link"><Icon name="settings" size={12} />Settings</span>
    </aside>
    <div className="lp-app-main">
      <div className="lp-app-head"><strong>{titles[tab]}</strong><span className="lp-app-dots"><i /><i /><i /></span></div>
      <div key={tab} className="lp-tab-panel">
        {tab === 'compare' ? <ComparePanel /> : tab === 'cases' ? <CasesPanel /> : <ResultsPanel />}
      </div>
    </div>
  </div>
}

function MarqueeCard({ kind, hidden }: { kind: string; hidden?: boolean }) {
  if (kind === 'editors') return <div className="lp-mq-card" aria-hidden={hidden}>
    <div className="lp-mq-head"><span className="lp-mq-ico lp-tone-orange"><Icon name="compare" size={13} /></span><strong>Prompt editors</strong><small>v1.2 → v1.3</small></div>
    <div className="lp-mq-editors">
      <div><em>Old prompt</em><p>For refund requests, mention the 14 days return window.</p></div>
      <div><em>New prompt</em><p>For refunds, refer customers to our return policy.</p></div>
    </div>
    <div className="lp-mq-chips"><span>Clear</span><span>Copy</span><span>2,214 chars</span></div>
  </div>
  if (kind === 'broke') return <div className="lp-mq-card" aria-hidden={hidden}>
    <div className="lp-mq-head"><span className="lp-mq-ico lp-tone-red"><Icon name="info" size={13} /></span><strong>WHAT BROKE?</strong><small>1 regression</small></div>
    <div className="lp-mq-line bad"><span>!</span><div><strong>Refund eligibility</strong><small>Missing “14 days”</small></div></div>
    <div className="lp-mq-line bad"><span>!</span><div><strong>Refund tone</strong><small>Passed on old · failed on new</small></div></div>
    <div className="lp-mq-line ok"><span>✓</span><div><strong>Delayed order</strong><small>Passed on both</small></div></div>
  </div>
  if (kind === 'suite') return <div className="lp-mq-card" aria-hidden={hidden}>
    <div className="lp-mq-head"><span className="lp-mq-ico lp-tone-green"><Icon name="cases" size={13} /></span><strong>Test suites</strong><small>Customer support</small></div>
    {MOCK_CASES.map(c => <div className="lp-mq-line plain" key={c.name}><span className={'lp-toggle on'} /><div><strong>{c.name}</strong><small>{c.rule}</small></div></div>)}
  </div>
  if (kind === 'history') return <div className="lp-mq-card" aria-hidden={hidden}>
    <div className="lp-mq-head"><span className="lp-mq-ico lp-tone-violet"><Icon name="history" size={13} /></span><strong>Run history</strong><small>Saved runs</small></div>
    <div className="lp-mq-line plain"><span className="lp-mq-score">100%<i>→</i><b>67%</b></span><div><strong>Customer support assistant</strong><small>v1.2 → v1.3 · 1 regression</small></div></div>
    <div className="lp-mq-line plain"><span className="lp-mq-score">100%<i>→</i><b>100%</b></span><div><strong>Billing replies</strong><small>v2.0 → v2.1 · no regressions</small></div></div>
  </div>
  return <div className="lp-mq-card" aria-hidden={hidden}>
    <div className="lp-mq-head"><span className="lp-mq-ico lp-tone-amber"><Icon name="check" size={13} /></span><strong>Validation rules</strong><small>Three checks</small></div>
    <div className="lp-mq-rules">
      <div><strong>Contains</strong><small>Required text, any letter case</small></div>
      <div><strong>Max words</strong><small>Counts the words in a reply</small></div>
      <div><strong>Valid JSON</strong><small>Parses the whole reply</small></div>
    </div>
  </div>
}

const FEATURES: { icon: string; title: string; text: string; go: AppPage }[] = [
  { icon: 'compare', title: 'Prompt Comparison', go: 'New Comparison', text: 'Put two prompt versions side by side. Run the same test cases against both and see what changed.' },
  { icon: 'cases', title: 'Test Suites', go: 'Test Cases', text: 'Save reusable checks. Use Contains, Max words and Valid JSON rules, or import cases from a CSV file.' },
  { icon: 'history', title: 'Regression Reports', go: 'Run History', text: 'See pass rates, improved cases and a WHAT BROKE? list with the exact reason for every failure.' },
]

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

export default function Landing({ session, onEnter, onTryDemo, onStart, onLogin, onSignUp }: LandingProps) {
  const [tab, setTab] = useState<TabId>('compare')
  const [menu, setMenu] = useState<string | null>(null)
  const [scrolled, setScrolled] = useState(false)
  const navRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) return
    const id = setInterval(() => setTab(prev => TABS[(TABS.findIndex(t => t.id === prev) + 1) % TABS.length].id), 5200)
    return () => clearInterval(id)
  }, [tab])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!menu) return
    const onDown = (e: MouseEvent) => { if (!(e.target as Element).closest('.lp-nav-drop')) setMenu(null) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null) }
    document.addEventListener('mousedown', onDown); document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [menu])

  const menus = [
    { label: 'Product', items: [['Prompt comparison', 'Enter two prompts and run tests', () => onEnter('New Comparison')], ['Test suites', 'Reusable cases and rules', () => onEnter('Test Cases')], ['Run history', 'Saved runs and regressions', () => onEnter('Run History')]] },
    { label: 'Solutions', items: [['Demo mode', 'Try the workspace with sample data', onTryDemo], ['Live AI comparisons', 'For signed-in users · 20 per day', () => onEnter('New Comparison')], ['Templates', 'Start from a ready-made case', () => onEnter('Templates')]] },
    { label: 'Resources', items: [['Documentation', 'Rules, results and setup', () => onEnter('Documentation')], ['Settings', 'Account and workspace', () => onEnter('Settings')], ['Templates', 'Common prompt checks', () => onEnter('Templates')]] },
  ] as const

  const start = onStart

  return <div className="lp">
    <div className="lp-glow lp-glow-left" aria-hidden="true" />
    <div className="lp-glow lp-glow-right" aria-hidden="true" />

    <header className={'lp-nav-wrap' + (scrolled ? ' scrolled' : '')}>
      <nav className="lp-nav" ref={navRef} aria-label="Main">
        <button type="button" className="lp-brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><Mark size={27} /><span>PromptCheck</span></button>
        <div className="lp-nav-links">
          {menus.map(m => <div className="lp-nav-drop" key={m.label}>
            <button type="button" className="lp-nav-link" aria-expanded={menu === m.label} aria-haspopup="true" onClick={() => setMenu(menu === m.label ? null : m.label)}>{m.label}<Icon name="down" size={13} /></button>
            {menu === m.label && <div className="lp-menu">{m.items.map(([label, note, go]) => <button type="button" key={label} onClick={() => { setMenu(null); go() }}><strong>{label}</strong><small>{note}</small></button>)}</div>}
          </div>)}
          <a className="lp-nav-link" href="#plans" onClick={event => { event.preventDefault(); setMenu(null); scrollToSection('plans') }}>Plans &amp; limits</a>
        </div>
        <div className="lp-nav-actions">
          {session ? <button type="button" className="lp-btn lp-btn-dark lp-btn-sm" onClick={() => onEnter('Dashboard')}>Open workspace</button>
            : <><button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={onLogin}>Log in</button><button type="button" className="lp-btn lp-btn-dark lp-btn-sm" onClick={onSignUp}>Sign up</button></>}
        </div>
      </nav>
    </header>

    <main id="landing-main" tabIndex={-1} className="lp-main">
      <section className="lp-hero" id="product">
        <div className="lp-grid" aria-hidden="true" />
        <Reveal className="lp-hero-inner lp-hero-reveal">
          <a className="lp-pill lp-hero-item lp-hero-pill" href="#features" onClick={event => { event.preventDefault(); scrollToSection('features') }}><span className="lp-pill-dot" />New: live Gemini comparisons with a daily limit per account<span className="lp-pill-link">Read more <Icon name="right" size={12} /></span></a>
          <h1 className="lp-hero-item lp-hero-title">Catch prompt regressions before they ship</h1>
          <p className="lp-sub lp-hero-item lp-hero-copy">PromptCheck is the prompt regression workspace. Compare two prompt versions against the same test cases, and see exactly what broke before your users do.</p>
          <div className="lp-cta-row lp-hero-item lp-hero-actions">
            <button type="button" className="lp-btn lp-btn-dark lp-btn-lg" onClick={start}>Start for free <Icon name="right" size={15} /></button>
            <button type="button" className="lp-btn lp-btn-ghost lp-btn-lg" onClick={onTryDemo}>Try the demo</button>
          </div>
          <p className="lp-hero-note lp-hero-item lp-hero-note-reveal">Start in demo mode. Sign in to sync workspaces and run live comparisons.</p>
        </Reveal>

        <div className="lp-stage lp-anim lp-a6">
          <div className="lp-tabs" role="tablist" aria-label="Product views">
            {TABS.map(t => <button type="button" key={t.id} role="tab" aria-selected={tab === t.id} className={'lp-tab' + (tab === t.id ? ' active' : '')} onClick={() => setTab(t.id)}><span className={'lp-tab-ico ' + t.tone}><Icon name={t.icon} size={14} /></span>{t.label}</button>)}
          </div>
          <div className="lp-frame-outer">
            <div className="lp-frame">
              <MockApp tab={tab} />
            </div>
          </div>
        </div>
      </section>

      <section className="lp-scale" id="scale">
        <Reveal className="lp-scale-copy">
          <span className="lp-eyebrow">Built for real prompt work</span>
          <h2 className="lp-h2">Clear checks for every prompt change</h2>
          <p className="lp-p">Send the same test inputs to both prompt versions, check each response against your rules, and see exactly what changed.</p>
          <div className="lp-counters">
            <div><small>Validation rules</small><strong><Counter to={3} /></strong></div>
            <div><small>Test cases per live run</small><strong><Counter to={10} /></strong></div>
            <div><small>Live comparisons per account each day</small><strong><Counter to={20} /></strong></div>
          </div>
        </Reveal>
        <Reveal className="lp-scale-visual" delay={120}>
          <div className="lp-globe-wrap"><Globe /></div>
          <div className="lp-feed">
            <div className="lp-feed-card lp-feed-a"><div className="lp-feed-head"><Icon name="compare" size={13} />New comparison</div><div className="lp-feed-field"><Mark size={16} /><span>Old v1.2 → New v1.3</span></div><div className="lp-feed-field"><Icon name="cases" size={13} /><span>4 test cases enabled</span></div></div>
            <div className="lp-feed-card lp-feed-b"><div className="lp-feed-head"><Icon name="info" size={13} />Regression found</div><div className="lp-feed-field"><span className="lp-red-dot" /><span>Missing “14 days”</span></div></div>
            <div className="lp-feed-card lp-feed-c"><div className="lp-feed-head"><Icon name="history" size={13} />Run completed</div><div className="lp-feed-field"><span className="lp-green-dot" /><span>6 passed · 2 regressed</span></div></div>
            <div className="lp-feed-card lp-feed-d"><div className="lp-feed-head"><Icon name="user" size={13} />Workspace saved</div><div className="lp-feed-field"><span className="lp-violet-dot" /><span>Synced to your workspace</span></div></div>
          </div>
        </Reveal>
      </section>

      <section className="lp-flow" id="how">
        <Reveal className="lp-flow-head">
          <span className="lp-eyebrow">How a run works</span>
          <h2 className="lp-h2">One prompt change, every check in one place</h2>
          <p className="lp-p">PromptCheck sends the same test case to both prompt versions, applies your rules to each reply, then compares the outcomes.</p>
        </Reveal>
        <Reveal className="lp-orbit" delay={100}>
          <div className="lp-wire lp-wire-left" aria-hidden="true"><span className="lp-spark" /></div>
          <div className="lp-wire lp-wire-right" aria-hidden="true"><span className="lp-spark lp-spark-b" /></div>
          <div className="lp-wire lp-wire-down" aria-hidden="true"><span className="lp-spark lp-spark-c" /></div>
          <div className="lp-node lp-node-hub"><Mark size={20} /><span>promptcheck · compare</span></div>
          <div className="lp-node lp-node-left"><span className="lp-node-ico lp-tone-orange"><Icon name="edit" size={17} /></span><div><strong>Old prompt</strong><small>v1.2 · baseline</small></div></div>
          <div className="lp-node lp-node-right"><span className="lp-node-ico lp-tone-violet"><Icon name="edit" size={17} /></span><div><strong>New prompt</strong><small>v1.3 · candidate</small></div></div>
          <div className="lp-orbit-app">
            <div className="lp-orbit-bar"><span><i /><i /><i /></span><em>promptcheck / run</em></div>
            <div className="lp-orbit-body">
              <div className="lp-orbit-stat"><small>Old pass rate</small><strong>100%</strong></div>
              <div className="lp-orbit-stat"><small>New pass rate</small><strong className="bad-text">67%</strong></div>
              <div className="lp-orbit-broke"><Icon name="info" size={13} /><span><strong>WHAT BROKE?</strong> Refund eligibility · missing “14 days”</span></div>
            </div>
          </div>
        </Reveal>
        <div className="lp-feature-grid">
          {FEATURES.map((f, i) => <Reveal key={f.title} delay={i * 90} className="lp-feature">
            <span className="lp-feature-ico"><Icon name={f.icon} size={19} /></span>
            <h3>{f.title}</h3>
            <p>{f.text}</p>
            <button type="button" className="lp-more" onClick={() => onEnter(f.go)}>Open in workspace <Icon name="right" size={12} /></button>
          </Reveal>)}
        </div>
      </section>

      <section className="lp-quote-wrap">
        <Reveal className="lp-quote">
          <p className="lp-quote-text">A prompt change is only safe when you can see what it breaks. PromptCheck shows the exact cases that passed before and fail now, before your users find out.</p>
          <div className="lp-quote-by">
            <div className="lp-quote-brand"><Mark size={24} /><strong>PromptCheck</strong></div>
            <small>The idea behind every run</small>
            <button type="button" className="lp-more" onClick={() => onEnter('Documentation')}>Read the docs <Icon name="right" size={12} /></button>
          </div>
        </Reveal>
      </section>

      <section className="lp-marquee-sec" id="features">
        <Reveal className="lp-marquee-head">
          <span className="lp-eyebrow">Inside the workspace</span>
          <h2 className="lp-h2">Everything you need to trust a prompt change</h2>
        </Reveal>
        <div className="lp-marquee" aria-label="Product views">
          <div className="lp-marquee-track">
            {['editors', 'broke', 'suite', 'history', 'rules'].map(k => <MarqueeCard key={k} kind={k} />)}
            {['editors', 'broke', 'suite', 'history', 'rules'].map(k => <MarqueeCard key={'b-' + k} kind={k} hidden />)}
          </div>
        </div>
      </section>

      <section className="lp-final" id="plans">
        <Reveal className="lp-final-inner lp-final-reveal">
          <span className="lp-final-mark"><Mark size={58} /></span>
          <h2 className="lp-final-title">Start with sample data. Run live comparisons when you’re ready.</h2>
          <p className="lp-sub">Explore with sample prompts and test cases at no cost. Signed-in accounts can run up to 20 live AI comparisons each day.</p>
          <div className="lp-cta-row">
            <button type="button" className="lp-btn lp-btn-dark lp-btn-lg" onClick={start}>Start for free <Icon name="right" size={15} /></button>
            {session ? <button type="button" className="lp-btn lp-btn-ghost lp-btn-lg" onClick={() => onEnter('Dashboard')}>Open workspace</button>
              : <button type="button" className="lp-btn lp-btn-ghost lp-btn-lg" onClick={onLogin}>Log in</button>}
          </div>
        </Reveal>
      </section>
    </main>

    <footer className="lp-footer">
      <div className="lp-footer-inner">
        <div className="lp-footer-brand"><button type="button" className="lp-brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}><Mark size={24} /><span>PromptCheck</span></button><p>Compare prompt versions against the same test cases, and see what broke.</p></div>
        <div className="lp-footer-cols">
          <div><strong>Product</strong><button type="button" onClick={() => onEnter('New Comparison')}>New comparison</button><button type="button" onClick={() => onEnter('Test Cases')}>Test cases</button><button type="button" onClick={() => onEnter('Run History')}>Run history</button><button type="button" onClick={() => onEnter('Templates')}>Templates</button></div>
          <div><strong>Workspace</strong><button type="button" onClick={() => onEnter('Dashboard')}>Dashboard</button><button type="button" onClick={() => onEnter('Documentation')}>Documentation</button><button type="button" onClick={() => onEnter('Settings')}>Settings</button></div>
          <div><strong>Account</strong>{session ? <button type="button" onClick={() => onEnter('Dashboard')}>Open workspace</button> : <><button type="button" onClick={onLogin}>Log in</button><button type="button" onClick={onSignUp}>Sign up</button></>}<a href="#product" onClick={event => { event.preventDefault(); scrollToSection('product') }}>Back to top</a></div>
        </div>
      </div>
      <div className="lp-footer-base"><span>© 2026 PromptCheck</span><span>Demo runs use illustrative data. Live runs send prompts to Google Gemini. Do not enter confidential information.</span></div>
    </footer>
  </div>
}

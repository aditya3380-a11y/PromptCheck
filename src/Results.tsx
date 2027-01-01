import { useState, type ReactNode } from 'react'
import { type Run, rate, outcome, ruleLabel, checkRule, regressionReason } from './model'
import { Icon, Button, Empty, formatDate } from './ui'

export function ResultsSkeleton() {
  return <div className="results-skeleton" role="status" aria-live="polite" aria-label="Running comparison">
    <div className="stats-grid">{Array.from({ length: 5 }, (_, i) => <div className="stat" key={i}><span className="skeleton skeleton-label"/><span className="skeleton skeleton-value"/></div>)}</div>
    <div className="skeleton skeleton-banner"/>
    {Array.from({ length: 3 }, (_, i) => <div className="skeleton skeleton-row" key={i}/>)}
    <p className="subtle">Evaluating enabled test cases against both prompts…</p>
  </div>
}

export function ResultsView({ run, notify }: { run: Run; notify: (message: string) => void }) {
  const [filter, setFilter] = useState('All')
  const [copied, setCopied] = useState('')
  const broke = run.results.filter(r => r.oldPass && !r.newPass)
  const improved = run.results.filter(r => !r.oldPass && r.newPass).length
  const counts: Record<string, number> = { All: run.results.length, Regressed: broke.length, Improved: improved, Unchanged: run.results.length - improved - broke.length }
  const filtered = run.results.filter(r => filter === 'All' || outcome(r) === filter)

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key); notify('Response copied')
      setTimeout(() => setCopied(cur => cur === key ? '' : cur), 1600)
    } catch { notify('Clipboard is unavailable. Select the response text to copy it.') }
  }

  return <div className="results-view">
    <div className="role-summary"><span><strong>Baseline</strong> · {run.oldVersion}</span><span><strong>Candidate</strong> · {run.newVersion}</span></div>
    <div className="stats-grid">{[['Baseline pass rate', rate(run.results, 'oldPass') + '%'], ['Candidate pass rate', rate(run.results, 'newPass') + '%'], ['Improved', improved], ['Regressed', broke.length], ['Unchanged', counts.Unchanged]].map(([label, value]) => <div className="stat" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>

    <div className={'broke-box ' + (broke.length ? '' : 'no-break')} role="region" aria-label="What broke">
      <div className="broke-head"><strong>WHAT BROKE?</strong>{broke.length > 0 && <span className="pill bad">{broke.length} {broke.length === 1 ? 'regression' : 'regressions'}</span>}</div>
      {broke.length
        ? <ul className="broke-list">{broke.map(r => <li key={r.test.id}>
          <div><strong>{r.test.name}</strong><span className="pill bad">{r.test.rule.type === 'contains' ? 'Missing content' : r.test.rule.type === 'json' ? 'Invalid JSON' : 'Word limit exceeded'}</span></div>
          <p>{regressionReason(r)}</p>
        </li>)}</ul>
        : <p>No previously passing case failed in this run.</p>}
    </div>

    <div className="result-filters" role="group" aria-label="Filter results">{['All', 'Regressed', 'Improved', 'Unchanged'].map(f => <button type="button" className={filter === f ? 'selected' : ''} aria-pressed={filter === f} key={f} onClick={() => setFilter(f)}>{f} <span className="filter-count">{counts[f]}</span></button>)}</div>

    {filtered.map(r => <details className="result-detail" key={r.test.id}>
      <summary>
        <Icon name="right" size={15}/>
        <strong>{r.test.name}</strong>
        <span className="summary-chips">
          <span className={'pill ' + (r.oldPass ? 'good' : 'bad')}>Baseline {r.oldPass ? 'pass' : 'fail'}</span>
          <span className={'pill ' + (r.newPass ? 'good' : 'bad')}>Candidate {r.newPass ? 'pass' : 'fail'}</span>
        </span>
        <span className={'pill outcome ' + (outcome(r) === 'Regressed' ? 'bad' : outcome(r) === 'Improved' ? 'good' : '')}>{outcome(r)}</span>
      </summary>
      <p className="detail-rule"><strong>{ruleLabel(r.test)}</strong>{r.test.rule.type !== 'json' && ' · ' + r.test.rule.value}{r.test.expected && ' — ' + r.test.expected}</p>
      <div className="response-grid">
        {([[`Baseline · ${run.oldVersion}`, r.old, r.oldPass], [`Candidate · ${run.newVersion}`, r.next, r.newPass]] as const).map(([label, reply, pass]) => {
          const check = checkRule(r.test.rule, reply.text)
          const key = r.test.id + label
          return <div className="response" key={label}>
            <div><strong>{label}</strong><span className={'pill ' + (pass ? 'good' : 'bad')}>{pass ? 'Pass' : 'Fail'}</span></div>
            <pre>{reply.text}</pre>
            <div className="response-foot">
              <span className={'validation ' + (check.pass ? 'ok' : 'fail')}><Icon name={check.pass ? 'check' : 'close'} size={13}/>{check.detail}</span>
              <span className="response-meta">
                {reply.ms !== undefined && <small>{reply.ms} ms</small>}
                {reply.ms !== undefined && reply.tokens !== undefined && <small>·</small>}
                {reply.tokens !== undefined && <small>{reply.tokens} tokens</small>}
                <button type="button" className="icon-btn copy-btn" title="Copy response" aria-label={'Copy ' + label.toLowerCase()} onClick={() => void copy(key, reply.text)}><Icon name={copied === key ? 'check' : 'copy'} size={14}/></button>
              </span>
            </div>
          </div>
        })}
      </div>
    </details>)}
    {!filtered.length && <p className="subtle">No cases match this filter.</p>}
  </div>
}

type RunSortKey = 'name' | 'pass' | 'regressions' | 'date'

export function RunTable({ runs, open }: { runs: Run[]; open: (r: Run) => void }) {
  const [sort, setSort] = useState<{ key: RunSortKey; dir: 'asc' | 'desc' }>({ key: 'date', dir: 'desc' })
  const [page, setPage] = useState(1)
  if (!runs.length) return <Empty icon="history" title="No previous runs" text="Run a comparison to see its results here."/>
  const regressionsOf = (r: Run) => r.results.filter(x => x.oldPass && !x.newPass).length
  const sorted = [...runs].sort((a, b) => {
    const value = sort.key === 'name' ? a.name.localeCompare(b.name) : sort.key === 'pass' ? rate(a.results, 'newPass') - rate(b.results, 'newPass') : sort.key === 'regressions' ? regressionsOf(a) - regressionsOf(b) : +new Date(a.date) - +new Date(b.date)
    return sort.dir === 'asc' ? value : -value
  })
  const perPage = 10
  const pages = Math.max(1, Math.ceil(sorted.length / perPage))
  const current = Math.min(page, pages)
  const rows = sorted.slice((current - 1) * perPage, current * perPage)
  const toggle = (key: RunSortKey) => setSort(s => s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' })
  const Th = ({ k, children }: { k: RunSortKey; children: ReactNode }) => <th aria-sort={sort.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button type="button" className={'th-sort' + (sort.key === k ? ' active' : '') + (sort.key === k && sort.dir === 'asc' ? ' asc' : '')} title={'Sort by ' + String(children).toLowerCase()} onClick={() => toggle(k)}>{children}<Icon name="chevrons" size={12}/></button>
  </th>
  return <div>
    <div className="table-wrap"><table className="run-table">
      <thead><tr><Th k="name">Comparison</Th><th>Old prompt</th><th>New prompt</th><Th k="pass">Pass rate</Th><Th k="regressions">Regressions</Th><th>Status</th><Th k="date">Date</Th><th><span className="sr-only">Open</span></th></tr></thead>
      <tbody>{rows.map(r => <tr key={r.id}>
        <td><button type="button" className="table-link" onClick={() => open(r)}>{r.name}</button><small>{r.source === 'demo' ? 'Demo data' : 'Gemini run'}</small></td>
        <td className="mono">{r.oldVersion}</td><td className="mono">{r.newVersion}</td>
        <td>{rate(r.results, 'newPass')}%</td>
        <td><span className={'pill ' + (regressionsOf(r) ? 'bad' : 'good')}>{regressionsOf(r)}</span></td>
        <td><span className="pill good">Completed</span></td>
        <td className="nowrap">{formatDate(r.date)}</td>
        <td><button type="button" className="icon-btn" aria-label={'Open ' + r.name} title="Open results" onClick={() => open(r)}><Icon name="right"/></button></td>
      </tr>)}</tbody>
    </table></div>
    {pages > 1 && <div className="table-pager">
      <span>Page {current} of {pages} · {sorted.length} runs</span>
      <div className="pager-actions">
        <Button disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</Button>
        <Button disabled={current === pages} onClick={() => setPage(current + 1)}>Next</Button>
      </div>
    </div>}
  </div>
}

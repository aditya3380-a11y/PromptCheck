import { type Run, rate } from './model'
import { Empty } from './ui'

const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

// Analytics built only from saved runs. No sample or invented numbers.
export function RunInsights({ runs }: { runs: Run[] }) {
  const points = [...runs].sort((a, b) => +new Date(a.date) - +new Date(b.date)).slice(-10)
  const regressions = new Map<string, number>()
  runs.forEach(r => r.results.forEach(x => { if (x.oldPass && !x.newPass) regressions.set(x.test.name, (regressions.get(x.test.name) || 0) + 1) }))
  const top = [...regressions.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const maxTop = top[0]?.[1] || 1
  const W = 640, H = 210, padL = 38, padR = 12, padT = 14, padB = 30
  const plotW = W - padL - padR, plotH = H - padT - padB
  const slot = plotW / Math.max(points.length, 1)
  const barW = Math.min(34, slot * 0.52)
  const y = (v: number) => padT + plotH * (1 - v / 100)

  return <div className="insights-grid">
    <section className="insight-card">
      <div className="insight-head">
        <div><h2>Pass rate by run</h2><p>New prompt pass rate for each saved run, oldest to newest.</p></div>
        <span className="insight-legend"><i />Pass rate</span>
      </div>
      {points.length ? <svg className="chart" viewBox={'0 0 ' + W + ' ' + H} role="img" aria-label="Bar chart of new prompt pass rate by saved run">
        {[0, 50, 100].map(v => <g key={v}>
          <line className="chart-grid" x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} />
          <text className="chart-axis" x={padL - 8} y={y(v) + 3.5} textAnchor="end">{v}%</text>
        </g>)}
        {points.map((r, i) => {
          const value = rate(r.results, 'newPass')
          const regs = r.results.filter(x => x.oldPass && !x.newPass).length
          const cx = padL + slot * i + slot / 2
          const topY = y(value)
          return <g key={r.id}>
            <title>{r.name + ' · ' + shortDate(r.date) + ' · ' + value + '% passed · ' + regs + ' regression' + (regs === 1 ? '' : 's')}</title>
            <rect className={'chart-bar' + (i === points.length - 1 ? ' latest' : '')} x={cx - barW / 2} y={topY} width={barW} height={Math.max(padT + plotH - topY, 1)} rx={4} style={{ animationDelay: (i * 55) + 'ms' }} />
            <text className="chart-axis" x={cx} y={H - 9} textAnchor="middle">{shortDate(r.date)}</text>
          </g>
        })}
      </svg> : <Empty icon="history" title="No runs yet" text="Run a comparison to see pass rate history here."/>}
    </section>
    <section className="insight-card">
      <div className="insight-head">
        <div><h2>Regressions by test case</h2><p>Cases that passed on the old prompt and failed on the new prompt.</p></div>
      </div>
      {top.length ? <ul className="regression-list">{top.map(([name, count]) => <li key={name}>
        <span className="regression-name" title={name}>{name}</span>
        <span className="regression-track" aria-hidden="true"><i style={{ width: Math.round((count / maxTop) * 100) + '%' }}/></span>
        <span className="regression-count">{count}</span>
      </li>)}</ul> : <Empty icon="check" title="No regressions recorded" text="Saved runs have no case that passed before and failed now."/>}
    </section>
  </div>
}

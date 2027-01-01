import { useEffect, useRef, useState, type ReactNode } from 'react'
import { type TestCase, type Rule, makeCase, ruleLabel } from './model'
import { Icon, Button, Modal } from './ui'

export type BulkAction = 'enable' | 'disable' | 'duplicate' | 'delete'

export function CaseForm({ initial, save, close }: { initial?: TestCase; save: (t: TestCase) => void; close: () => void }) {
  const [item, setItem] = useState<TestCase>(initial || makeCase('', '', 'contains', ''))
  const [err, setErr] = useState('')
  const change = (patch: Partial<TestCase>) => setItem(p => ({ ...p, ...patch }))
  return <Modal title={initial ? 'Edit test case' : 'Add test case'} close={close}>
    <form onSubmit={e => {
      e.preventDefault()
      if (!item.name.trim() || !item.input.trim() || (item.rule.type === 'contains' && !item.rule.value.trim()) || (item.rule.type === 'words' && !/^[1-9]\d*$/.test(item.rule.value))) { setErr('Enter a name, an input and a valid rule value.'); return }
      save({ ...item, name: item.name.trim(), rule: { type: item.rule.type, value: item.rule.value.trim() } })
    }} className="form">
      <label>Case name<input autoFocus value={item.name} maxLength={100} onChange={e => change({ name: e.target.value })} placeholder="e.g. Refund eligibility"/></label>
      <label>User input<textarea value={item.input} maxLength={2000} onChange={e => change({ input: e.target.value })} placeholder="Enter the user message"/></label>
      <label>Expected behaviour<input value={item.expected} maxLength={500} onChange={e => change({ expected: e.target.value })} placeholder="Describe the expected response"/></label>
      <label>Category<input value={item.category} maxLength={80} onChange={e => change({ category: e.target.value })} placeholder="e.g. Refund Handling"/></label>
      <div className="form-row">
        <label>Validation rule<select value={item.rule.type} onChange={e => change({ rule: { type: e.target.value as Rule['type'], value: '' } })}><option value="contains">Contains</option><option value="words">Max words</option><option value="json">Valid JSON</option></select></label>
        {item.rule.type !== 'json' && <label>Rule value<input value={item.rule.value} inputMode={item.rule.type === 'words' ? 'numeric' : 'text'} maxLength={item.rule.type === 'words' ? 5 : 200} onChange={e => change({ rule: { ...item.rule, value: e.target.value } })} placeholder={item.rule.type === 'words' ? '50' : 'Required text'}/></label>}
      </div>
      <p className="form-hint">{item.rule.type === 'contains' ? 'Contains passes when the response includes this text. Case is ignored.' : item.rule.type === 'words' ? 'Max words passes when the response has no more words than this number.' : 'Valid JSON passes when the whole response can be parsed as JSON.'}</p>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="modal-actions"><Button onClick={close}>Cancel</Button><button className="btn primary" type="submit">Save case</button></div>
    </form>
  </Modal>
}

type Props = {
  rows: TestCase[]
  onOpen: (t: TestCase) => void
  onToggle: (t: TestCase) => void
  onDuplicate: (t: TestCase) => void
  onDelete: (t: TestCase) => void
  onBulk: (action: BulkAction, ids: string[]) => void
}

type CaseSortKey = 'name' | 'rule' | 'enabled'

export function CaseTable({ rows, onOpen, onToggle, onDuplicate, onDelete, onBulk }: Props) {
  const [selected, setSelected] = useState<string[]>([])
  const [sort, setSort] = useState<{ key: CaseSortKey; dir: 'asc' | 'desc' }>({ key: 'name', dir: 'asc' })
  const [page, setPage] = useState(1)
  const allRef = useRef<HTMLInputElement>(null)
  const selectedIds = selected.filter(id => rows.some(row => row.id === id))
  const sorted = [...rows].sort((a, b) => {
    const value = sort.key === 'name' ? a.name.localeCompare(b.name) : sort.key === 'rule' ? ruleLabel(a).localeCompare(ruleLabel(b)) : Number(a.enabled) - Number(b.enabled)
    return sort.dir === 'asc' ? value : -value
  })
  const perPage = 10
  const pages = Math.max(1, Math.ceil(sorted.length / perPage))
  const current = Math.min(page, pages)
  const visible = sorted.slice((current - 1) * perPage, current * perPage)
  const visibleSelected = visible.filter(r => selectedIds.includes(r.id))
  const allSelected = visible.length > 0 && visibleSelected.length === visible.length

  useEffect(() => { if (allRef.current) allRef.current.indeterminate = visibleSelected.length > 0 && !allSelected })

  const toggle = (key: CaseSortKey) => setSort(s => s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' })
  const Th = ({ k, className, children }: { k: CaseSortKey; className?: string; children: ReactNode }) => <th className={className} aria-sort={sort.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
    <button type="button" className={'th-sort' + (sort.key === k ? ' active' : '') + (sort.key === k && sort.dir === 'asc' ? ' asc' : '')} onClick={() => toggle(k)}>{children}<Icon name="chevrons" size={12}/></button>
  </th>
  const toggleOne = (id: string, checked: boolean) => setSelected(prev => checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter(x => x !== id))
  const toggleAll = (checked: boolean) => setSelected(checked ? [...new Set([...selectedIds, ...visible.map(r => r.id)])] : selectedIds.filter(id => !visible.some(r => r.id === id)))
  const runBulk = (action: BulkAction) => { onBulk(action, selectedIds); setSelected([]) }

  return <div className="case-list">
    {selectedIds.length > 0 && <div className="bulk-bar" role="region" aria-label="Bulk actions">
      <span>{selectedIds.length} selected</span>
      <Button onClick={() => runBulk('enable')}>Enable</Button>
      <Button onClick={() => runBulk('disable')}>Disable</Button>
      <Button onClick={() => runBulk('duplicate')}>Duplicate</Button>
      <Button kind="danger" onClick={() => runBulk('delete')}>Delete</Button>
      <button type="button" className="text-btn" onClick={() => setSelected([])}>Clear</button>
    </div>}
    <div className="table-wrap"><table className="case-table">
      <thead><tr>
        <th className="col-check"><input ref={allRef} type="checkbox" checked={allSelected} onChange={e => toggleAll(e.target.checked)} aria-label="Select all test cases" title="Select all"/></th>
        <Th k="name" className="col-case">Test case</Th><Th k="rule" className="col-rule">Validation</Th><Th k="enabled" className="col-enabled">Enabled</Th><th className="col-actions"><span className="sr-only">Actions</span></th>
      </tr></thead>
      <tbody>{visible.map(t => <tr key={t.id}>
        <td className="col-check"><input type="checkbox" checked={selectedIds.includes(t.id)} onChange={e => toggleOne(t.id, e.target.checked)} aria-label={'Select ' + t.name}/></td>
        <td className="col-case"><button type="button" className="table-link" onClick={() => onOpen(t)}>{t.name}</button><small className="truncate">{t.input}</small></td>
        <td className="col-rule"><span className="rule-chip"><Icon name={t.rule.type === 'json' ? 'code' : t.rule.type === 'words' ? 'file' : 'check'} size={13}/>{ruleLabel(t)}{t.rule.type !== 'json' && ' · ' + t.rule.value}</span></td>
        <td className="col-enabled"><button type="button" role="switch" aria-checked={t.enabled} aria-label={'Enable ' + t.name} className={'switch ' + (t.enabled ? 'on' : '')} onClick={() => onToggle(t)}><span/></button></td>
        <td className="col-actions"><div className="row-actions">
          <button type="button" className="icon-btn" title="Edit case" aria-label={'Edit ' + t.name} onClick={() => onOpen(t)}><Icon name="edit" size={15}/></button>
          <button type="button" className="icon-btn" title="Duplicate case" aria-label={'Duplicate ' + t.name} onClick={() => onDuplicate(t)}><Icon name="copy" size={15}/></button>
          <button type="button" className="icon-btn" title="Delete case" aria-label={'Delete ' + t.name} onClick={() => onDelete(t)}><Icon name="trash" size={15}/></button>
        </div></td>
      </tr>)}</tbody>
    </table></div>
    {pages > 1 && <div className="table-pager">
      <span>Page {current} of {pages} · {rows.length} cases</span>
      <div className="pager-actions">
        <Button disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</Button>
        <Button disabled={current === pages} onClick={() => setPage(current + 1)}>Next</Button>
      </div>
    </div>}
  </div>
}

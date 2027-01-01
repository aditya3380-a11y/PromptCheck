import { useState, type KeyboardEvent } from 'react'
import { Icon } from './ui'

const MAX_CHARS = 2000
type Props = {
  title: string
  version: string
  setVersion: (s: string) => void
  value: string
  setValue: (s: string) => void
  notify: (message: string) => void
}

export function Editor({ title, version, setVersion, value, setValue, notify }: Props) {
  const [scroll, setScroll] = useState(0)
  const [scrollX, setScrollX] = useState(0)
  const lines = Math.max(9, value.split('\n').length)

  const copy = async () => {
    try { await navigator.clipboard.writeText(value); notify(title + ' copied') }
    catch { notify('Clipboard is unavailable. Select the text and copy it manually.') }
  }

  // Tab inserts two spaces instead of moving focus out of the editor.
  const indent = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    const area = e.currentTarget
    const start = area.selectionStart
    const end = area.selectionEnd
    const next = (value.slice(0, start) + '  ' + value.slice(end)).slice(0, MAX_CHARS)
    setValue(next)
    requestAnimationFrame(() => { area.selectionStart = area.selectionEnd = Math.min(start + 2, next.length) })
  }

  return <div className="editor-card">
    <div className="editor-head">
      <div className="editor-title">
        <span className="small-icon"><Icon name="file" size={16}/></span>
        <strong>{title}</strong>
        <input aria-label={title + ' version'} title="Edit version label" className={'version ' + (title.toLowerCase().includes('candidate') ? 'candidate' : '')} value={version} maxLength={12} onChange={e => setVersion(e.target.value)}/>
      </div>
      <div className="editor-actions">
        <button type="button" className="text-btn" onClick={() => void copy()} disabled={!value} title={'Copy ' + title.toLowerCase()}><Icon name="copy" size={14}/>Copy</button>
        <button type="button" className="text-btn" onClick={() => setValue('')} disabled={!value} title="Clear this prompt">Clear</button>
      </div>
    </div>
    <div className="code-area">
      <div className="line-numbers" aria-hidden="true"><div style={{ transform: 'translateY(-' + scroll + 'px)' }}>{Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}</div></div>
      <div className="code-input">
        <pre aria-hidden="true" className="code-highlight" style={{ transform: 'translate(' + -scrollX + 'px,' + -scroll + 'px)' }}>{value.split('\n').map((line, i) => <span key={i} className={i === 0 ? 'code-intro' : /^(For |Respond |Keep |Be )/.test(line) ? 'code-directive' : ''}>{line}{'\n'}</span>)}</pre>
        <textarea aria-label={title} title="Press Tab to indent" spellCheck={false} wrap="off" maxLength={MAX_CHARS} value={value} placeholder="Enter your prompt here…" onKeyDown={indent} onScroll={e => { setScroll(e.currentTarget.scrollTop); setScrollX(e.currentTarget.scrollLeft) }} onChange={e => setValue(e.target.value)}/>
      </div>
    </div>
    <div className="editor-foot"><span><span className="status-dot muted-dot"/>Plain text · Tab indents</span><span>{value.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters</span></div>
  </div>
}

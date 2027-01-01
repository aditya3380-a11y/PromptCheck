import { useEffect, useId, useRef, type ReactNode } from 'react'

const paths: Record<string, ReactNode> = {
  logo: <><path d="M8 4H4v16h4M16 4h4v16h-4"/><path d="m8 12 3 3 5-6"/></>,
  dashboard: <><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="3" y="14" width="8" height="7" rx="1.5"/><rect x="14" y="11" width="7" height="10" rx="1.5"/></>,
  compare: <><path d="M8 3H4v18h4M16 3h4v18h-4M9 8h6m-3-3 3 3-3 3m3 5H9m3-3-3 3 3 3"/></>,
  cases: <><path d="M9 3h6m-5 0v7l-6 9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2l-6-9V3M7 15h10"/></>,
  history: <><path d="M3 12a9 9 0 1 1 3 6.7M3 6v6h6m3-5v5l3 2"/></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/></>,
  book: <><path d="M12 6C9 3 5 3 3 4v15c4-1 6 0 9 2 3-2 5-3 9-2V4c-3-1-6-1-9 2Zm0 0v15"/></>,
  settings: <><path d="m9 3-1 3-3 1-2 4 2 2v4l4 3 3-1 3 1 4-3v-4l2-2-2-4-3-1-1-3Z"/><circle cx="12" cy="11.5" r="3"/></>,
  chevrons: <><path d="m8 9 4-4 4 4m-8 6 4 4 4-4"/></>,
  down: <path d="m6 9 6 6 6-6"/>, right: <path d="m9 6 6 6-6 6"/>,
  play: <path d="m8 5 11 7-11 7z"/>, plus: <path d="M12 5v14M5 12h14"/>,
  file: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8m-8 4h5"/></>,
  code: <><path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16"/></>,
  moon: <path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></>,
  check: <path d="m5 12 4 4L19 6"/>, close: <path d="m6 6 12 12M18 6 6 18"/>,
  copy: <><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3"/></>,
  trash: <><path d="M4 7h16M9 7V4h6v3m3 0-1 14H7L6 7m4 4v6m4-6v6"/></>,
  edit: <><path d="m4 20 4-1 12-12-4-4L4 15zM13 6l4 4"/></>,
  search: <><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/></>,
  grid: <><rect x="3" y="4" width="8" height="16" rx="1"/><rect x="13" y="4" width="8" height="16" rx="1"/></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></>,
  upload: <><path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  bolt: <path d="m13 2-9 12h7l-1 8 10-13h-7z"/>,
  terminal: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3m6 0h4"/></>,
}

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

export function Logo() {
  return <span className="logo-mark"><Icon name="logo" size={23}/></span>
}

export function Button({ children, onClick, kind = 'secondary', disabled = false, title }: { children: ReactNode; onClick?: () => void; kind?: string; disabled?: boolean; title?: string }) {
  return <button type="button" className={'btn ' + kind} onClick={onClick} disabled={disabled} title={title}>{children}</button>
}

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      if (dialog?.open) dialog.close()
      requestAnimationFrame(() => returnFocus.current?.focus())
    }
  }, [])
  return <dialog ref={ref} className="modal" aria-labelledby={titleId} onCancel={close} onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div className="modal-head"><h2 id={titleId}>{title}</h2><button type="button" className="icon-btn" aria-label="Close dialog" title="Close" onClick={close}><Icon name="close"/></button></div>{children}
  </dialog>
}

export function Empty({ icon, title, text, action }: { icon: string; title: string; text: string; action?: ReactNode }) {
  return <div className="empty"><span className="empty-icon"><Icon name={icon} size={23}/></span><strong>{title}</strong><p>{text}</p>{action && <div className="empty-action">{action}</div>}</div>
}

export const formatDate = (date: string) => new Date(date).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

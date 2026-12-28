import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Confirm } from './Confirm'

type Props = {
  title: string
  onClose: () => void
  onSubmit: () => void
  /** Unsaved changes: closing asks first. */
  dirty: boolean
  /** Stays visible under the scrolling content. */
  footer: ReactNode
  children: ReactNode
}

/** Bottom sheet on phones, centred dialog on desktop, with a pinned header and footer. Render it only while open. */
export function Sheet({ title, onClose, onSubmit, dirty, footer, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])

  const [asking, setAsking] = useState(false)
  const requestClose = () => {
    if (dirty) setAsking(true)
    else onClose()
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit()
  }

  return (
    <>
      <dialog
        ref={ref}
        className="sheet"
        onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); requestClose() } }}
        onClose={(e) => e.target === ref.current && onClose()}
        onClick={(e) => e.target === ref.current && requestClose()}
      >
        <form className="sheet-form" onSubmit={submit} noValidate>
          <header className="sheet-head row"><h2>{title}</h2><button type="button" className="btn ghost" onClick={requestClose}>Zamknij</button></header>
          <div className="sheet-body">{children}</div>
          <footer className="sheet-foot">{footer}</footer>
        </form>
      </dialog>
      {asking && (
        <Confirm title="Zamknąć bez zapisywania?" message="Wpisane zmiany przepadną." action="Odrzuć zmiany" onConfirm={onClose} onCancel={() => setAsking(false)} />
      )}
    </>
  )
}

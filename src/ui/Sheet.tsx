import { useEffect, useRef, type ReactNode } from 'react'

/** Bottom sheet on phones, centred dialog on desktop. Render it only while open. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="sheet" onClose={(e) => e.target === ref.current && onClose()} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet-body">
        <header className="row"><h2>{title}</h2><button type="button" className="btn ghost" onClick={onClose}>Zamknij</button></header>
        {children}
      </div>
    </dialog>
  )
}

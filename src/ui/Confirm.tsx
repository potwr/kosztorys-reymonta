import { useEffect, useId, useRef } from 'react'

type Props = {
  title: string
  message?: string
  /** Label of the button that goes ahead. */
  action: string
  onConfirm: () => void
  onCancel: () => void
}

/** The app's own yes/no question, stacked over whatever is open. Render it only while asking. */
export function Confirm({ title, message, action, onConfirm, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  return (
    <dialog
      ref={ref}
      className="confirm"
      role="alertdialog"
      aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onCancel() }}
      onClose={onCancel}
    >
      <h2 id={id}>{title}</h2>
      {message && <p>{message}</p>}
      <div className="confirm-actions">
        <button type="button" className="btn ghost" autoFocus onClick={onCancel}>Anuluj</button>
        <button type="button" className="btn danger" onClick={onConfirm}>{action}</button>
      </div>
    </dialog>
  )
}

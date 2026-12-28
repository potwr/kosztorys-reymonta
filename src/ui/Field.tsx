import type { ReactNode } from 'react'

/** Labelled control with its validation message right under it. */
export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {error && <small className="form-error" role="alert">{error}</small>}
    </label>
  )
}

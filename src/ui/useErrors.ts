import { useRef, useState } from 'react'

/** One validation message per field name; the first invalid control gets focus. */
export function useErrors<K extends string>() {
  const [errors, setErrors] = useState<Partial<Record<K, string>>>({})
  const root = useRef<HTMLDivElement>(null)

  /** True when there is nothing to report. */
  const check = (next: Partial<Record<K, string | false>>) => {
    const found = Object.fromEntries(Object.entries(next).filter(([, message]) => message)) as Partial<Record<K, string>>
    setErrors(found)
    if (Object.keys(found).length === 0) return true
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
    return false
  }

  return { errors, check, root }
}

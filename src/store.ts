import { createClient, type SupabaseClient, type RealtimeChannel } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SUPABASE_KEY, SUPABASE_URL } from './config'
import type { Actions, Data, Preview } from './types'

const STORAGE = 'kosztorys-pass'

/** What the device keeps and sends: SHA-256 of the password (HTTP headers cannot carry Polish characters). */
export const readKey = () => localStorage.getItem(STORAGE) ?? ''

export async function storePassword(password: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password.trim().normalize('NFC')))
  const key = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
  localStorage.setItem(STORAGE, key)
  return key
}

async function channelName(key: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('channel:' + key))
  return 'k-' + [...new Uint8Array(hash)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function loadAll(db: SupabaseClient): Promise<Data> {
  const results = await Promise.all([
    db.from('categories').select('*').order('position').order('name'),
    db.from('items').select('*').order('position').order('name'),
    db.from('variants').select('*').order('name'),
    db.from('payments').select('*').order('position').order('name'),
    db.from('settings').select('*').single(),
  ])
  const failed = results.find((r) => r.error)
  if (failed?.error) throw new Error(failed.error.message)
  const [categories, items, variants, payments, settings] = results.map((r) => r.data)
  return { categories, items, variants, payments, settings } as Data
}

function liveRows(all: Data): Data {
  const categories = all.categories.filter((c) => !c.deleted_at)
  const cats = new Set(categories.map((c) => c.id))
  const items = all.items.filter((i) => !i.deleted_at && cats.has(i.category_id))
  const ids = new Set(items.map((i) => i.id))
  return {
    categories, items,
    variants: all.variants.filter((v) => !v.deleted_at && ids.has(v.item_id)),
    payments: all.payments.filter((p) => !p.deleted_at),
    settings: all.settings,
  }
}

export function useStore(key: string) {
  const db = useMemo(() => createClient(SUPABASE_URL, SUPABASE_KEY, { global: { headers: { 'x-app-key': key } }, auth: { persistSession: false } }), [key])
  const [all, setAll] = useState<Data | null>(null)
  const [denied, setDenied] = useState(false)
  const [error, setError] = useState('')
  const channel = useRef<RealtimeChannel | null>(null)

  const reload = useCallback(async () => {
    try {
      const check = await db.rpc('check_key')
      if (check.error) throw new Error(check.error.message)
      if (!check.data) return setDenied(true)
      setDenied(false)
      setAll(await loadAll(db))
      setError('')
    } catch (e) {
      setError('Nie udało się pobrać danych: ' + (e as Error).message)
    }
  }, [db])

  useEffect(() => {
    void reload()
    let closed = false
    void channelName(key).then((name) => {
      if (closed) return
      channel.current = db.channel(name).on('broadcast', { event: 'changed' }, () => void reload()).subscribe()
    })
    const onVisible = () => { if (!document.hidden) void reload() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      closed = true
      document.removeEventListener('visibilitychange', onVisible)
      if (channel.current) void db.removeChannel(channel.current)
    }
  }, [db, key, reload])

  const actions = useMemo<Actions>(() => {
    const done = async (message: string | undefined) => {
      if (message) { setError('Nie zapisano: ' + message); return false }
      await reload()
      void channel.current?.send({ type: 'broadcast', event: 'changed', payload: {} })
      return true
    }
    return {
      save: async (table, row) => {
        const { id, ...values } = row as { id?: string | number }
        const query = id === undefined ? db.from(table).insert(values).select('id') : db.from(table).update(values).eq('id', id).select('id')
        const { error, data } = await query
        return done(error?.message ?? (data?.length ? undefined : 'brak dostępu do wiersza'))
      },
      create: async (table, row) => {
        const { error, data } = await db.from(table).insert(row).select('id')
        const ok = await done(error?.message ?? (data?.length ? undefined : 'brak dostępu do wiersza'))
        return ok ? String(data![0].id) : null
      },
      remove: async (table, id) => done((await db.from(table).update({ deleted_at: new Date().toISOString() }).eq('id', id)).error?.message),
      restore: async (table, id) => done((await db.from(table).update({ deleted_at: null }).eq('id', id)).error?.message),
      reorder: async (table, ids) => {
        const results = await Promise.all(ids.map((id, i) => db.from(table).update({ position: i + 1 }).eq('id', id).select('id')))
        const failed = results.find((r) => r.error || !r.data?.length)
        if (!failed) return done(undefined)
        // Some rows may already be written: show what the database holds before the error.
        await reload()
        return done(failed.error?.message ?? 'brak dostępu do wiersza')
      },
      fetchPreview: async (url) => {
        const { data, error } = await db.functions.invoke('og-image', { body: { url }, headers: { 'x-app-key': key } })
        if (error) return null
        // An older deployed function answers with the image only.
        const found = data as Partial<Preview>
        return { image: found.image ?? null, title: found.title ?? null, price: found.price ?? null }
      },
    }
  }, [db, key, reload])

  const data = useMemo(() => all && liveRows(all), [all])
  return { data, all, denied, error, actions }
}

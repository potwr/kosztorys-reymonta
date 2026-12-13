export type Category = { id: string; name: string; color: string; position: number; in_contract: boolean; deleted_at: string | null }
export type Item = {
  id: string; category_id: string; name: string; note: string | null; room: string | null
  source: 'gm' | 'own' | 'termolit'; price_min: number | null; price_max: number | null
  quantity: number | null; unit: string | null
  status: 'estimate' | 'confirmed' | 'paid'; actual: number | null
  included: boolean; optional: boolean; position: number; deleted_at: string | null
}
export type Variant = {
  id: string; item_id: string; name: string; price_min: number | null; price_max: number | null
  url: string | null; image_url: string | null; note: string | null; selected: boolean; deleted_at: string | null
}
export type Payment = { id: string; name: string; amount: number; trigger_text: string | null; due_date: string | null; paid: boolean; position: number; deleted_at: string | null }
export type Settings = { id: number; budget: number }
export type Data = { categories: Category[]; items: Item[]; variants: Variant[]; payments: Payment[]; settings: Settings }
export type Table = 'categories' | 'items' | 'variants' | 'payments' | 'settings'
export type Actions = {
  /** Insert (no id) or update (with id). Resolves false and shows an error banner on failure. */
  save: <T extends object>(table: Table, row: T) => Promise<boolean>
  /** Soft delete: sets deleted_at. */
  remove: (table: Exclude<Table, 'settings'>, id: string) => Promise<boolean>
  restore: (table: Exclude<Table, 'settings'>, id: string) => Promise<boolean>
  /** Writes position 1..n in the given order. Resolves false and shows an error banner on failure. */
  reorder: (table: 'categories', ids: string[]) => Promise<boolean>
  /** Product photo URL read from a shop page, or null. */
  fetchImage: (url: string) => Promise<string | null>
}
/** `data` holds live rows only (not deleted, parents not deleted). `all` includes deleted ones, for the trash. */
export type ViewProps = { data: Data; all: Data; actions: Actions }

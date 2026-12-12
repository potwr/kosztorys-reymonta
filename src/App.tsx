import { useState } from 'react'
import { readKey, useStore } from './store'
import { CostsView } from './views/CostsView'
import { PaymentsView } from './views/PaymentsView'
import { ChartsView } from './views/ChartsView'
import { MoreView } from './views/MoreView'

const TABS = [['costs', 'Koszty', CostsView], ['payments', 'Płatności', PaymentsView], ['charts', 'Wykresy', ChartsView], ['more', 'Więcej', MoreView]] as const
const key = readKey()

export function App() {
  const { data, all, denied, error, actions } = useStore(key)
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('costs')

  if (!key || denied) return <main className="empty"><h1>Potrzebny pełny link</h1><p>Otwórz aplikację z linku, który zawiera klucz dostępu.</p></main>
  const View = TABS.find((t) => t[0] === tab)![2]
  return (
    <>
      {error && <p className="banner" role="alert">{error}</p>}
      <main>{data && all ? <View data={data} all={all} actions={actions} /> : <p className="empty">Wczytuję…</p>}</main>
      <nav className="tabs">
        {TABS.map(([id, label]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>)}
      </nav>
    </>
  )
}

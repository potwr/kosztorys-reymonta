import { useState } from 'react'
import { readKey, storePassword, useStore } from './store'
import { CostsView } from './views/CostsView'
import { PaymentsView } from './views/PaymentsView'
import { ChartsView } from './views/ChartsView'
import { MoreView } from './views/MoreView'

const TABS = [['costs', 'Koszty', CostsView], ['payments', 'Płatności', PaymentsView], ['charts', 'Wykresy', ChartsView], ['more', 'Więcej', MoreView]] as const

export function App() {
  const [key, setKey] = useState(readKey)
  if (!key) return <Login onKey={setKey} />
  return <Main key={key} pass={key} onKey={setKey} />
}

function Login({ onKey, wrong }: { onKey: (key: string) => void; wrong?: boolean }) {
  const [password, setPassword] = useState('')
  const [empty, setEmpty] = useState(false)
  return (
    <main className="empty">
      <h1>Kosztorys</h1>
      <form noValidate onSubmit={async (e) => { e.preventDefault(); setEmpty(!password.trim()); if (password.trim()) onKey(await storePassword(password)) }}>
        <label className="field"><span>Hasło</span><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus /></label>
        {empty && <p className="form-error" role="alert">Wpisz hasło.</p>}
        {wrong && <p className="notice" role="alert">Złe hasło. Spróbuj ponownie.</p>}
        <p><button type="submit" className="btn login-btn">Wejdź</button></p>
      </form>
    </main>
  )
}

function Main({ pass, onKey }: { pass: string; onKey: (key: string) => void }) {
  const { data, all, denied, error, actions } = useStore(pass)
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('costs')

  if (denied) return <Login onKey={onKey} wrong />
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

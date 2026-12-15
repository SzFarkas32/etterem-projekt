import { useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'

type SectorName = 'I.' | 'II.' | 'III.' | 'IV.' | 'V.'

type Table = {
  id: number
  seats: number
  available: boolean
}

type Sector = {
  name: SectorName
  className: string
  tables: Table[]
}

const initialSectors: Sector[] = [
  { name: 'I.', className: 'sector-one', tables: [
    { id: 101, seats: 4, available: true }, { id: 102, seats: 6, available: true }, { id: 103, seats: 2, available: true },
  ]},
  { name: 'II.', className: 'sector-two', tables: [
    { id: 201, seats: 4, available: true }, { id: 202, seats: 6, available: true }, { id: 203, seats: 2, available: false },
  ]},
  { name: 'III.', className: 'sector-three', tables: [
    { id: 301, seats: 6, available: true }, { id: 302, seats: 4, available: true }, { id: 303, seats: 2, available: true },
  ]},
  { name: 'IV.', className: 'sector-four', tables: [
    { id: 401, seats: 2, available: true }, { id: 402, seats: 4, available: true }, { id: 403, seats: 6, available: true },
  ]},
  { name: 'V.', className: 'sector-five', tables: [
    { id: 501, seats: 4, available: false }, { id: 502, seats: 2, available: false }, { id: 503, seats: 6, available: false },
  ]},
]

function App() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [loggedIn, setLoggedIn] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [selectedSector, setSelectedSector] = useState<SectorName>('I.')
  const [guests, setGuests] = useState(2)
  const [sectors, setSectors] = useState(initialSectors)
  const [message, setMessage] = useState<{ type: 'success' | 'fallback' | 'error'; text: string } | null>(null)

  const handleAuth = async (event: FormEvent) => {
    event.preventDefault()

    if (!email.includes('@') || password.length < 4) {
      setLoginError('Adj meg érvényes email címet és legalább 4 karakteres jelszót.')
      return
    }

    setLoginError('')

    try {
      const response = await fetch(`http://localhost:3001/api/${authMode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json()

      if (!response.ok) {
        setLoginError(data.error || 'A művelet nem sikerült.')
        return
      }

      if (authMode === 'register') {
        setAuthMode('login')
        setPassword('')
        setLoginError('A regisztráció sikeres. Most jelentkezhetsz be.')
        return
      }

      setLoggedIn(true)
    } catch {
      setLoginError('A backend nem érhető el. Ellenőrizd, hogy fut-e a 3001-es porton.')
    }
  }

  const findTable = (sector: Sector, partySize: number) =>
    sector.tables
      .filter((table) => table.available && table.seats >= partySize)
      .sort((a, b) => a.seats - b.seats)[0]

  const handleBooking = (event: FormEvent) => {
    event.preventDefault()
    if (!loggedIn) return

    const preferred = sectors.find((sector) => sector.name === selectedSector)
    const tableInPreferred = preferred ? findTable(preferred, guests) : undefined

    if (tableInPreferred && preferred) {
      setSectors((current) => current.map((sector) =>
        sector.name === preferred.name
          ? { ...sector, tables: sector.tables.map((table) => table.id === tableInPreferred.id ? { ...table, available: false } : table) }
          : sector,
      ))
      setMessage({ type: 'success', text: `Sikeres foglalás! ${guests} főre az ${preferred.name} szektor ${tableInPreferred.id} számú asztalán.` })
      return
    }

    const fallback = sectors
      .filter((sector) => sector.name !== selectedSector)
      .map((sector) => ({ sector, table: findTable(sector, guests) }))
      .find(({ table }) => table)

    if (fallback?.table) {
      setSectors((current) => current.map((sector) =>
        sector.name === fallback.sector.name
          ? { ...sector, tables: sector.tables.map((table) => table.id === fallback.table?.id ? { ...table, available: false } : table) }
          : sector,
      ))
      setMessage({ type: 'fallback', text: `A választott szektorban nem volt megfelelő asztal. Foglalás áthelyezve a(z) ${fallback.sector.name} szektorba.` })
      return
    }

    setMessage({ type: 'error', text: 'A foglalás nem lehetséges' })
  }

  return (
    <main className="booking-app">
      <section className="booking-panel">
        <header className="brand">
          <div className="brand-mark">R</div>
          <div>
            <strong>Római Étterem</strong>
            <span>ASZTALFOGLALÁS</span>
          </div>
        </header>

        {!loggedIn ? (
          <form className="login-form" onSubmit={handleAuth}>
            <p className="eyebrow">Üdvözöljük</p>
            <h1>{authMode === 'login' ? 'Bejelentkezés' : 'Regisztráció'}</h1>
            <div className="auth-tabs" aria-label="Fiók művelet">
              <button type="button" className={authMode === 'login' ? 'active' : ''} onClick={() => { setAuthMode('login'); setLoginError('') }}>Belépés</button>
              <button type="button" className={authMode === 'register' ? 'active' : ''} onClick={() => { setAuthMode('register'); setLoginError('') }}>Regisztráció</button>
            </div>
            <label>
              Email cím
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nev@pelda.hu" />
            </label>
            <label>
              Jelszó
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••" />
            </label>
            {loginError && <p className={loginError.startsWith('A regisztráció sikeres') ? 'form-success' : 'form-error'}>{loginError}</p>}
            <button className="primary-button" type="submit">{authMode === 'login' ? 'Belépés' : 'Fiók létrehozása'}</button>
          </form>
        ) : (
          <form className="booking-form" onSubmit={handleBooking}>
            <div className="account-row">
              <span>Bejelentkezve: <strong>{email}</strong></span>
              <button type="button" onClick={() => setLoggedIn(false)}>Kilépés</button>
            </div>
            <p className="eyebrow">Asztalfoglalás</p>
            <h1>Hova szeretnél ülni?</h1>

            <div className="sector-options" aria-label="Szektor választása">
              {sectors.map((sector) => (
                <button
                  key={sector.name}
                  type="button"
                  className={selectedSector === sector.name ? 'sector-option active' : 'sector-option'}
                  onClick={() => { setSelectedSector(sector.name); setMessage(null) }}
                >
                  {sector.name}
                </button>
              ))}
            </div>

            <label>
              Hány fő?
              <select value={guests} onChange={(event) => { setGuests(Number(event.target.value)); setMessage(null) }}>
                {[1, 2, 3, 4, 5, 6].map((size) => <option key={size} value={size}>{size} fő</option>)}
              </select>
            </label>

            <button className="primary-button" type="submit">Asztal foglalása</button>

            {message && (
              <div className={`booking-message ${message.type}`} role="status">
                {message.text}
              </div>
            )}
          </form>
        )}
      </section>

      <section className="floorplan-section">
        <div className="floorplan-header">
          <div>
            <p className="eyebrow">Éttermünk</p>
            <h2>Teremrészlegek</h2>
          </div>
          <div className="legend"><span /> Szabad <span className="occupied" /> Foglalt</div>
        </div>

        <div className="floorplan">
          <div className="entrance">BEJÁRAT</div>
          {sectors.map((sector) => (
            <button
              key={sector.name}
              type="button"
              className={`${sector.className} sector-block ${selectedSector === sector.name ? 'selected' : ''}`}
              onClick={() => setSelectedSector(sector.name)}
              aria-label={`${sector.name} szektor`}
            >
              <span className="sector-name">{sector.name}</span>
              <div className="table-grid">
                {sector.tables.map((table) => (
                  <span
                    key={table.id}
                    className={`table-marker ${table.available ? 'available' : 'occupied'}`}
                    title={`${table.seats} személyes asztal`}
                  >
                    {table.seats}
                  </span>
                ))}
              </div>
            </button>
          ))}
          <div className="wc">WC</div>
        </div>
      </section>
    </main>
  )
}

export default App

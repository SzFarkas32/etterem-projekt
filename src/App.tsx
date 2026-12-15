import { useEffect, useState } from 'react'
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
    { id: 201, seats: 4, available: true }, { id: 202, seats: 6, available: true }, { id: 203, seats: 2, available: true },
  ]},
  { name: 'III.', className: 'sector-three', tables: [
    { id: 301, seats: 6, available: true }, { id: 302, seats: 4, available: true }, { id: 303, seats: 2, available: true },
  ]},
  { name: 'IV.', className: 'sector-four', tables: [
    { id: 401, seats: 2, available: true }, { id: 402, seats: 4, available: true }, { id: 403, seats: 6, available: true },
  ]},
  { name: 'V.', className: 'sector-five', tables: [
    { id: 501, seats: 4, available: true }, { id: 502, seats: 2, available: true }, { id: 503, seats: 6, available: true },
  ]},
]

function App() {
  const [password, setPassword] = useState('')
  const [authPage, setAuthPage] = useState<'login' | 'register'>(() =>
    window.location.hash === '#register' ? 'register' : 'login'
  )
  const [loggedIn, setLoggedIn] = useState(() => Boolean(localStorage.getItem('loggedInEmail')))
  const [email, setEmail] = useState(() => localStorage.getItem('loggedInEmail') || '')
  const [loginError, setLoginError] = useState('')
  const [selectedSector, setSelectedSector] = useState<SectorName>('I.')
  const [guests, setGuests] = useState(2)
  const [sectors, setSectors] = useState(initialSectors)
  const [message, setMessage] = useState<{ type: 'success' | 'fallback' | 'error'; text: string } | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    const loadBookings = async () => {
      try {
        const response = await fetch('http://localhost:3001/api/bookings')
        if (!response.ok) return
        const data = await response.json()
        const bookedTableIds = new Set<number>(data.bookings.map((booking: { tableId: number }) => booking.tableId))
        setSectors(initialSectors.map((sector) => ({
          ...sector,
          tables: sector.tables.map((table) => ({
            ...table,
            available: table.available && !bookedTableIds.has(table.id),
          })),
        })))
      } catch {
        // The floor plan remains usable when the backend is temporarily unavailable.
      }
    }
    void loadBookings()
  }, [])

  const handleAuth = async (event: FormEvent) => {
    event.preventDefault()

    if (!email.includes('@') || password.length < 4) {
      setLoginError('Adj meg érvényes email címet és legalább 4 karakteres jelszót.')
      return
    }

    setLoginError('')

    try {
      const response = await fetch(`http://localhost:3001/api/${authPage}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json()

      if (!response.ok) {
        setLoginError(data.error || 'A művelet nem sikerült.')
        return
      }

      if (authPage === 'register') {
        setAuthPage('login')
        window.location.hash = 'login'
        setPassword('')
        setLoginError('A regisztráció sikeres. Most jelentkezhetsz be.')
        return
      }

      localStorage.setItem('loggedInEmail', data.email)
      setEmail(data.email)
      setLoggedIn(true)
    } catch {
      setLoginError('A backend nem érhető el. Ellenőrizd, hogy fut-e a 3001-es porton.')
    }
  }

  const findTable = (sector: Sector, partySize: number) =>
    sector.tables
      .filter((table) => table.available && table.seats >= partySize)
      .sort((a, b) => a.seats - b.seats)[0]

  const saveBooking = async (table: Table, sector: Sector) => {
    setIsSaving(true)
    try {
      const response = await fetch('http://localhost:3001/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tableId: table.id, sector: sector.name, guests, email }),
      })
      const data = await response.json()

      if (!response.ok) {
        setMessage({ type: 'error', text: data.error || 'A foglalás nem sikerült.' })
        return false
      }

      const bookedResponse = await fetch('http://localhost:3001/api/bookings')
      if (bookedResponse.ok) {
        const bookedData = await bookedResponse.json()
        const bookedTableIds = new Set<number>(bookedData.bookings.map((booking: { tableId: number }) => booking.tableId))
        setSectors(initialSectors.map((currentSector) => ({
          ...currentSector,
          tables: currentSector.tables.map((currentTable) => ({
            ...currentTable,
            available: currentTable.available && !bookedTableIds.has(currentTable.id),
          })),
        })))
      }
      return true
    } catch {
      setMessage({ type: 'error', text: 'A backend nem érhető el.' })
      return false
    } finally {
      setIsSaving(false)
    }
  }

  const handleBooking = async (event: FormEvent) => {
    event.preventDefault()
    if (!loggedIn) return

    const preferred = sectors.find((sector) => sector.name === selectedSector)
    const tableInPreferred = preferred ? findTable(preferred, guests) : undefined

    if (tableInPreferred && preferred) {
      const saved = await saveBooking(tableInPreferred, preferred)
      if (!saved) return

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
      const saved = await saveBooking(fallback.table, fallback.sector)
      if (!saved) return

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

  const goToAuthPage = (page: 'login' | 'register') => {
    setAuthPage(page)
    setLoginError('')
    window.location.hash = page
  }

  if (!loggedIn) {
    return (
      <main className="auth-page">
        <header className="auth-brand">
          <div className="brand-mark">R</div>
          <div>
            <strong>Római Étterem</strong>
            <span>ASZTALFOGLALÁS</span>
          </div>
        </header>

        <section className="auth-card">
          <p className="eyebrow">Fiók</p>
          <h1>{authPage === 'login' ? 'Bejelentkezés' : 'Regisztráció'}</h1>

          <form className="auth-form" onSubmit={handleAuth}>
            <label>
              Email cím
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="nev@pelda.hu" />
            </label>
            <label>
              Jelszó
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••" />
            </label>
            {loginError && <p className={loginError.startsWith('A regisztráció sikeres') ? 'form-success' : 'form-error'}>{loginError}</p>}
            <button className="primary-button" type="submit">{authPage === 'login' ? 'Belépés' : 'Fiók létrehozása'}</button>
          </form>

          <p className="auth-switch">
            {authPage === 'login' ? 'Még nincs fiókod?' : 'Már van fiókod?'}
            <button type="button" onClick={() => goToAuthPage(authPage === 'login' ? 'register' : 'login')}>
              {authPage === 'login' ? 'Regisztráció' : 'Bejelentkezés'}
            </button>
          </p>
        </section>
      </main>
    )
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

        <form className="booking-form" onSubmit={handleBooking}>
            <div className="account-row">
              <span>Bejelentkezve: <strong>{email}</strong></span>
              <button type="button" onClick={() => { localStorage.removeItem('loggedInEmail'); setLoggedIn(false); goToAuthPage('login') }}>Kilépés</button>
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

            <button className="primary-button" type="submit" disabled={isSaving}>
              {isSaving ? 'Mentés...' : 'Asztal foglalása'}
            </button>

            {message && (
              <div className={`booking-message ${message.type}`} role="status">
                {message.text}
              </div>
            )}
          </form>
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

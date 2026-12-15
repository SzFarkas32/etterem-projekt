import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const usersFile = path.join(__dirname, 'users.json')
const bookingsFile = path.join(__dirname, 'bookings.json')
const port = Number(process.env.PORT || 3001)

async function readUsers() {
  try {
    return JSON.parse(await fs.readFile(usersFile, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
}

async function writeUsers(users) {
  await fs.writeFile(usersFile, JSON.stringify(users, null, 2))
}

async function readBookings() {
  try {
    const content = (await fs.readFile(bookingsFile, 'utf8')).trim()
    if (!content) return []

    const parsed = JSON.parse(content)
    return Array.isArray(parsed) ? parsed : []
  } catch (error) {
    if (error.code === 'ENOENT') return []
    return []
  }
}

async function writeBookings(bookings) {
  await fs.writeFile(bookingsFile, JSON.stringify(bookings, null, 2))
}

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex')
    crypto.scrypt(password, salt, 64, (error, derivedKey) => {
      if (error) reject(error)
      else resolve(`${salt}:${derivedKey.toString('hex')}`)
    })
  })
}

function verifyPassword(password, storedHash) {
  return new Promise((resolve, reject) => {
    const [salt, keyHex] = storedHash.split(':')
    crypto.scrypt(password, salt, 64, (error, derivedKey) => {
      if (error) reject(error)
      else resolve(crypto.timingSafeEqual(Buffer.from(keyHex, 'hex'), derivedKey))
    })
  })
}

function sendJson(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  })
  response.end(JSON.stringify(body))
}

async function readJson(request) {
  let body = ''
  for await (const chunk of request) body += chunk
  return body ? JSON.parse(body) : {}
}

const server = http.createServer(async (request, response) => {
  if (request.method === 'OPTIONS') {
    sendJson(response, 204, {})
    return
  }

  if (request.url === '/api/register' && request.method === 'POST') {
    try {
      const { email, password } = await readJson(request)
      const normalizedEmail = String(email || '').trim().toLowerCase()

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        sendJson(response, 400, { error: 'Adj meg érvényes email címet.' })
        return
      }
      if (String(password || '').length < 4) {
        sendJson(response, 400, { error: 'A jelszó legalább 4 karakter legyen.' })
        return
      }

      const users = await readUsers()
      if (users.some((user) => user.email === normalizedEmail)) {
        sendJson(response, 409, { error: 'Ez az email cím már regisztrálva van.' })
        return
      }

      users.push({ email: normalizedEmail, passwordHash: await hashPassword(password) })
      await writeUsers(users)
      sendJson(response, 201, { email: normalizedEmail })
    } catch {
      sendJson(response, 400, { error: 'Érvénytelen kérés.' })
    }
    return
  }

  if (request.url === '/api/bookings' && request.method === 'GET') {
    try {
      sendJson(response, 200, { bookings: await readBookings() })
    } catch {
      sendJson(response, 500, { error: 'Nem sikerült betölteni a foglalásokat.' })
    }
    return
  }

  if (request.url === '/api/bookings' && request.method === 'POST') {
    try {
      const { tableId, sector, guests, email } = await readJson(request)
      const numericTableId = Number(tableId)

      if (!numericTableId || !sector || !Number.isInteger(Number(guests))) {
        sendJson(response, 400, { error: 'Hiányzó foglalási adatok.' })
        return
      }

      const bookings = await readBookings()
      if (bookings.some((booking) => booking.tableId === numericTableId)) {
        sendJson(response, 409, { error: 'Ez az asztal már foglalt.' })
        return
      }

      const booking = {
        tableId: numericTableId,
        sector,
        guests: Number(guests),
        email: String(email || '').trim().toLowerCase(),
        createdAt: new Date().toISOString(),
      }
      bookings.push(booking)
      await writeBookings(bookings)
      sendJson(response, 201, { booking })
    } catch {
      sendJson(response, 400, { error: 'Érvénytelen foglalási kérés.' })
    }
    return
  }

  if (request.url === '/api/login' && request.method === 'POST') {
    try {
      const { email, password } = await readJson(request)
      const normalizedEmail = String(email || '').trim().toLowerCase()
      const user = (await readUsers()).find((item) => item.email === normalizedEmail)

      if (!user || !(await verifyPassword(String(password || ''), user.passwordHash))) {
        sendJson(response, 401, { error: 'Hibás email cím vagy jelszó.' })
        return
      }

      sendJson(response, 200, { email: user.email })
    } catch {
      sendJson(response, 400, { error: 'Érvénytelen kérés.' })
    }
    return
  }

  sendJson(response, 404, { error: 'Az elérési út nem található.' })
})

server.listen(port, () => {
  console.log(`Backend fut: http://localhost:${port}`)
})

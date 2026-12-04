import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { createOwnerDatabase } from './database.js'

const scryptAsync = promisify(scrypt)
const sessionLifetime = 8 * 60 * 60 * 1000
const failedLoginWindow = 15 * 60 * 1000
const maxFailedLogins = 5
const maxBodySize = 4096

function sendJson(response, status, value, headers = {}) {
  response.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  })
  response.end(JSON.stringify(value))
}

function getCookie(request, name) {
  const cookies = request.headers.cookie?.split(';') ?? []
  const pair = cookies.map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(`${name}=`))
  if (!pair) return ''
  try {
    return decodeURIComponent(pair.slice(name.length + 1))
  } catch {
    return ''
  }
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = ''

    if (!request.headers['content-type']?.startsWith('application/json')) {
      reject(Object.assign(new Error('Content-Type must be application/json.'), { status: 415 }))
      return
    }

    request.setEncoding('utf8')
    request.on('data', (chunk) => {
      body += chunk
      if (Buffer.byteLength(body) > maxBodySize) {
        reject(Object.assign(new Error('Request body is too large.'), { status: 413 }))
        request.destroy()
      }
    })
    request.on('end', () => {
      try {
        resolve(JSON.parse(body))
      } catch {
        reject(Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }))
      }
    })
    request.on('error', reject)
  })
}

function isValidSession(sessionId, sessions) {
  const session = sessions.get(sessionId)
  if (!session) return false
  if (session.expiresAt <= Date.now()) {
    sessions.delete(sessionId)
    return false
  }
  return true
}

function createCookie(sessionId, secure) {
  return `owner_session=${encodeURIComponent(sessionId)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${sessionLifetime / 1000}${secure ? '; Secure' : ''}`
}

function isValidDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.toISOString().slice(0, 10) === value
}

export function createAuthHandler({
  env = process.env,
  database = createOwnerDatabase(env),
} = {}) {
  const sessions = new Map()
  const loginAttempts = new Map()
  const secureCookies = env.NODE_ENV === 'production'

  return async function authHandler(request, response, next) {
    const url = new URL(request.url, 'http://localhost')
    if (!url.pathname.startsWith('/api/')) {
      next()
      return
    }

    if (['POST', 'DELETE'].includes(request.method) && request.headers.origin) {
      try {
        if (new URL(request.headers.origin).host !== request.headers.host) {
          sendJson(response, 403, { error: 'Cross-origin requests are not allowed.' })
          return
        }
      } catch {
        sendJson(response, 403, { error: 'Invalid request origin.' })
        return
      }
    }

    if (url.pathname === '/api/auth/session' && request.method === 'GET') {
      const sessionId = getCookie(request, 'owner_session')
      const authenticated = isValidSession(sessionId, sessions)
      sendJson(response, 200, {
        authenticated,
        username: authenticated ? env.OWNER_USERNAME : null,
      })
      return
    }

    if (url.pathname === '/api/auth/login' && request.method === 'POST') {
      const username = env.OWNER_USERNAME
      const passwordHash = env.OWNER_PASSWORD_HASH
      const passwordSalt = env.OWNER_PASSWORD_SALT
      if (!username || !passwordHash || !passwordSalt) {
        sendJson(response, 503, { error: 'Owner sign-in has not been configured. Run npm run setup:owner.' })
        return
      }

      const address = request.socket.remoteAddress ?? 'unknown'
      const attempts = loginAttempts.get(address)
      if (attempts && attempts.resetAt > Date.now() && attempts.count >= maxFailedLogins) {
        sendJson(response, 429, { error: 'Too many sign-in attempts. Try again in 15 minutes.' })
        return
      }

      let payload
      try {
        payload = await readJson(request)
      } catch (error) {
        sendJson(response, error.status ?? 400, { error: error.message })
        return
      }

      if (!payload || typeof payload !== 'object'
        || typeof payload.username !== 'string'
        || typeof payload.password !== 'string') {
        sendJson(response, 400, { error: 'Enter your username and password.' })
        return
      }

      const expectedHash = Buffer.from(passwordHash, 'hex')
      const salt = Buffer.from(passwordSalt, 'hex')
      if (expectedHash.length !== 64 || salt.length < 16) {
        sendJson(response, 503, { error: 'Owner sign-in configuration is invalid.' })
        return
      }

      let suppliedHash
      try {
        suppliedHash = await scryptAsync(payload.password, salt, expectedHash.length)
      } catch (error) {
        console.error('Password verification failed:', error)
        sendJson(response, 500, { error: 'Sign-in could not be completed.' })
        return
      }
      const validPassword = timingSafeEqual(expectedHash, suppliedHash)
      const validUsername = payload.username.trim().toLowerCase() === username.trim().toLowerCase()

      if (!validPassword || !validUsername) {
        const nextAttempts = attempts && attempts.resetAt > Date.now()
          ? { count: attempts.count + 1, resetAt: attempts.resetAt }
          : { count: 1, resetAt: Date.now() + failedLoginWindow }
        loginAttempts.set(address, nextAttempts)
        sendJson(response, 401, { error: 'The username or password is incorrect.' })
        return
      }

      loginAttempts.delete(address)
      const sessionId = randomBytes(32).toString('base64url')
      sessions.set(sessionId, { expiresAt: Date.now() + sessionLifetime })
      sendJson(response, 200, { authenticated: true, username }, { 'Set-Cookie': createCookie(sessionId, secureCookies) })
      return
    }

    if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
      const sessionId = getCookie(request, 'owner_session')
      sessions.delete(sessionId)
      sendJson(response, 200, { authenticated: false }, {
        'Set-Cookie': `owner_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookies ? '; Secure' : ''}`,
      })
      return
    }

    if (url.pathname.startsWith('/api/owner-data') || url.pathname.startsWith('/api/items') || url.pathname.startsWith('/api/employees')) {
      const sessionId = getCookie(request, 'owner_session')
      if (!isValidSession(sessionId, sessions)) {
        sendJson(response, 401, { error: 'Sign in to access owner tools.' })
        return
      }

      try {
        if (url.pathname === '/api/owner-data' && request.method === 'GET') {
          sendJson(response, 200, await database.getOwnerData())
          return
        }

        if (url.pathname === '/api/items' && request.method === 'POST') {
          const payload = await readJson(request)
          const name = typeof payload?.name === 'string' ? payload.name.trim() : ''
          const weightKg = Number(payload?.weightKg)
          const rate = Number(payload?.rate)
          const dateAdded = payload?.dateAdded
          if (!payload || !name || name.length > 100
            || !Number.isFinite(weightKg) || weightKg <= 0
            || !Number.isFinite(rate) || rate <= 0
            || !isValidDateOnly(dateAdded)) {
            sendJson(response, 400, { error: 'Enter an item name, weight, total rate, and valid date added.' })
            return
          }

          const item = await database.addItem({ name, weightKg, rate, dateAdded })
          sendJson(response, 201, item)
          return
        }

        if (url.pathname === '/api/employees' && request.method === 'POST') {
          const payload = await readJson(request)
          const name = typeof payload?.name === 'string' ? payload.name.trim() : ''
          const role = typeof payload?.role === 'string' ? payload.role.trim() : ''
          if (!payload || !name || name.length > 100 || !role || role.length > 60) {
            sendJson(response, 400, { error: 'Enter a valid employee name and role.' })
            return
          }

          const employee = await database.addEmployee({ name, role })
          sendJson(response, 201, employee)
          return
        }

        const paymentRoute = url.pathname.match(/^\/api\/employees\/([0-9a-f-]+)\/payments$/i)
        if (paymentRoute && request.method === 'POST') {
          const payload = await readJson(request)
          const amount = Number(payload?.amount)
          const paidOn = payload?.paidOn
          if (!Number.isFinite(amount) || amount <= 0 || !isValidDateOnly(paidOn)) {
            sendJson(response, 400, { error: 'Enter a valid payment amount and date.' })
            return
          }

          const payment = await database.addEmployeePayment(paymentRoute[1], { amount, paidOn })
          sendJson(response, 201, payment)
          return
        }

        const employeeId = url.pathname.match(/^\/api\/employees\/([0-9a-f-]+)$/i)?.[1]
        if (employeeId && request.method === 'DELETE') {
          const removed = await database.removeEmployee(employeeId)
          if (!removed) {
            sendJson(response, 404, { error: 'Employee was not found.' })
            return
          }
          sendJson(response, 200, { deleted: true })
          return
        }

        sendJson(response, 404, { error: 'Owner endpoint was not found.' })
      } catch (error) {
        if (error.status) {
          sendJson(response, error.status, { error: error.message })
        } else {
          console.error('Owner data request failed:', error)
          sendJson(response, 500, { error: 'Owner data could not be saved or loaded.' })
        }
      }
      return
    }

    sendJson(response, 404, { error: 'API endpoint was not found.' })
  }
}

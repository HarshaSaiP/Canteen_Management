
import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  createHash,
  createHmac,
} from 'node:crypto'
import { promisify } from 'node:util'
import { createOwnerDatabase } from './database.js'

const scryptAsync = promisify(scrypt)

const sessionLifetime = 8 * 60 * 60 * 1000
const failedLoginWindow = 15 * 60 * 1000
const maxFailedLogins = 5
const maxBodySize = 4096
const cookieName = 'owner_session'
const weekDays = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
const menuMeals = new Set(['Tiffin', 'Lunch', 'Dinner'])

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

  const pair = cookies
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${name}=`))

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
    let settled = false

    if (!request.headers['content-type']?.startsWith('application/json')) {
      reject(Object.assign(
        new Error('Content-Type must be application/json.'),
        { status: 415 }
      ))
      return
    }

    request.setEncoding('utf8')

    request.on('data', (chunk) => {
      if (settled) return

      body += chunk

      if (Buffer.byteLength(body) > maxBodySize) {
        settled = true
        reject(Object.assign(
          new Error('Request body is too large.'),
          { status: 413 }
        ))
        request.resume()
      }
    })

    request.on('end', () => {
      if (settled) return

      settled = true

      try {
        resolve(JSON.parse(body))
      } catch {
        reject(Object.assign(
          new Error('Request body must be valid JSON.'),
          { status: 400 }
        ))
      }
    })

    request.on('error', (error) => {
      if (!settled) {
        settled = true
        reject(error)
      }
    })
  })
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function signToken(token, secret) {
  return createHmac('sha256', secret)
    .update(token)
    .digest('base64url')
}

function createCookie(token, secret, secure) {
  const signature = signToken(token, secret)
  const value = `${token}.${signature}`

  return `${cookieName}=${encodeURIComponent(value)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${sessionLifetime / 1000}${secure ? '; Secure' : ''}`
}

function verifyCookie(request, secret) {
  const value = getCookie(request, cookieName)

  if (!value) return null

  const separator = value.lastIndexOf('.')

  if (separator <= 0) return null

  const token = value.slice(0, separator)
  const signature = value.slice(separator + 1)

  const expected = signToken(token, secret)

  const suppliedBuffer = Buffer.from(signature)
  const expectedBuffer = Buffer.from(expected)

  if (
    suppliedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(suppliedBuffer, expectedBuffer)
  ) {
    return null
  }

  return token
}

function clearCookie(secure) {
  return `${cookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure ? '; Secure' : ''}`
}

function isValidDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
}

export function getTodayDateInIndia(date = new Date()) {
  const dateParts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  )

  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`
}

export function createAuthHandler({
  env = process.env,
  database = createOwnerDatabase(env),
  } = {}) {
  const loginAttempts = new Map()

  const secret = env.OWNER_SESSION_SECRET
  const secureCookies = env.NODE_ENV === 'production'

  return async function authHandler(request, response, next) {
    try {
      const url = new URL(request.url, 'http://localhost')

      if (!url.pathname.startsWith('/api/')) {
        next()
        return
      }

      if (!secret || secret.length < 32) {
        sendJson(response, 503, {
          error: 'Session security is not configured.',
        })
        return
      }

      if (['POST', 'DELETE'].includes(request.method) && request.headers.origin) {
        try {
          if (new URL(request.headers.origin).host !== request.headers.host) {
            sendJson(response, 403, {
              error: 'Cross-origin requests are not allowed.',
            })
            return
          }
        } catch {
          sendJson(response, 403, {
            error: 'Invalid request origin.',
          })
          return
        }
      }

      // Check login session
      if (
        url.pathname === '/api/auth/session' &&
        request.method === 'GET'
      ) {
        const token = verifyCookie(request, secret)

        if (!token) {
          sendJson(response, 200, {
            authenticated: false,
            today: getTodayDateInIndia(),
          })
          return
        }

        const session = await database.getSession(hashToken(token))

        const authenticated = Boolean(
          session &&
          session.username === env.OWNER_USERNAME &&
          new Date(session.expires_at).getTime() > Date.now()
        )

        sendJson(response, 200, {
          authenticated,
          username: authenticated ? session.username : null,
          today: getTodayDateInIndia(),
        })

        return
      }

      // Owner login
      if (
        url.pathname === '/api/auth/login' &&
        request.method === 'POST'
      ) {
        const username = env.OWNER_USERNAME
        const passwordHash = env.OWNER_PASSWORD_HASH
        const passwordSalt = env.OWNER_PASSWORD_SALT

        if (!username || !passwordHash || !passwordSalt) {
          sendJson(response, 503, {
            error: 'Owner sign-in has not been configured.',
          })
          return
        }

        const address = request.socket?.remoteAddress ?? 'unknown'
        const attempts = loginAttempts.get(address)

        if (
          attempts &&
          attempts.resetAt > Date.now() &&
          attempts.count >= maxFailedLogins
        ) {
          sendJson(response, 429, {
            error: 'Too many sign-in attempts. Try again in 15 minutes.',
          })
          return
        }

        let payload

        try {
          payload = await readJson(request)
        } catch (error) {
          sendJson(response, error.status ?? 400, {
            error: error.message,
          })
          return
        }

        if (
          !payload ||
          typeof payload !== 'object' ||
          typeof payload.username !== 'string' ||
          typeof payload.password !== 'string'
        ) {
          sendJson(response, 400, {
            error: 'Enter your username and password.',
          })
          return
        }

        const expectedHash = Buffer.from(passwordHash, 'hex')
        const salt = Buffer.from(passwordSalt, 'hex')

        if (expectedHash.length !== 64 || salt.length < 16) {
          sendJson(response, 503, {
            error: 'Owner sign-in configuration is invalid.',
          })
          return
        }

        const suppliedHash = await scryptAsync(
          payload.password,
          salt,
          expectedHash.length
        )

        const validPassword = timingSafeEqual(
          expectedHash,
          suppliedHash
        )

        const validUsername =
          payload.username.trim().toLowerCase() ===
          username.trim().toLowerCase()

        if (!validPassword || !validUsername) {
          const nextAttempts =
            attempts && attempts.resetAt > Date.now()
              ? {
                  count: attempts.count + 1,
                  resetAt: attempts.resetAt,
                }
              : {
                  count: 1,
                  resetAt: Date.now() + failedLoginWindow,
                }

          loginAttempts.set(address, nextAttempts)

          sendJson(response, 401, {
            error: 'The username or password is incorrect.',
          })

          return
        }

        loginAttempts.delete(address)

        const token = randomBytes(32).toString('base64url')

        const expiresAt = new Date(
          Date.now() + sessionLifetime
        ).toISOString()

        await database.createSession({
          tokenHash: hashToken(token),
          username,
          expiresAt,
        })

        sendJson(
          response,
          200,
          {
            authenticated: true,
            username,
            today: getTodayDateInIndia(),
          },
          {
            'Set-Cookie': createCookie(token, secret, secureCookies),
          }
        )

        return
      }

      // Owner logout
      if (
        url.pathname === '/api/auth/logout' &&
        request.method === 'POST'
      ) {
        const token = verifyCookie(request, secret)

        if (token) {
          await database.deleteSession(hashToken(token))
        }

        sendJson(
          response,
          200,
          { authenticated: false },
          { 'Set-Cookie': clearCookie(secureCookies) }
        )

        return
      }

      // Protected owner APIs
      if (
        url.pathname.startsWith('/api/owner-data') ||
        url.pathname.startsWith('/api/items') ||
        url.pathname.startsWith('/api/food-items') ||
        url.pathname.startsWith('/api/employees') ||
        url.pathname.startsWith('/api/menu')
      ) {
        const token = verifyCookie(request, secret)

        if (!token) {
          sendJson(response, 401, {
            error: 'Sign in to access owner tools.',
          })
          return
        }

        const session = await database.getSession(hashToken(token))

        if (
          !session ||
          session.username !== env.OWNER_USERNAME ||
          new Date(session.expires_at).getTime() <= Date.now()
        ) {
          sendJson(response, 401, {
            error: 'Your session has expired. Please sign in again.',
          })
          return
        }

        // Get owner data
        if (
          url.pathname === '/api/owner-data' &&
          request.method === 'GET'
        ) {
          sendJson(response, 200, {
            ...await database.getOwnerData(),
            today: getTodayDateInIndia(),
          })
          return
        }

        if (
          url.pathname === '/api/menu' &&
          request.method === 'PUT'
        ) {
          const payload = await readJson(request)
          const submittedEntries = payload?.entries

          if (!Array.isArray(submittedEntries) || submittedEntries.length !== 21) {
            sendJson(response, 400, {
              error: 'Provide one menu entry for each meal and weekday.',
            })
            return
          }

          const entries = []
          const entryKeys = new Set()
          for (const entry of submittedEntries) {
            const meal = typeof entry?.meal === 'string' ? entry.meal : ''
            const day = typeof entry?.day === 'string' ? entry.day : ''
            const item = typeof entry?.item === 'string' ? entry.item.trim() : null
            const key = `${meal}:${day}`

            if (
              !menuMeals.has(meal) ||
              !weekDays.has(day) ||
              item === null ||
              item.length > 100 ||
              entryKeys.has(key)
            ) {
              sendJson(response, 400, {
                error: 'Menu entries must have a valid meal, weekday, and item up to 100 characters.',
              })
              return
            }

            entryKeys.add(key)
            entries.push({ meal, day, item })
          }

          const savedEntries = await database.saveWeeklyMenu(entries)
          sendJson(response, 200, { entries: savedEntries })
          return
        }

        // Add item
        if (
          url.pathname === '/api/items' &&
          request.method === 'POST'
        ) {
          const payload = await readJson(request)

          const name = typeof payload?.name === 'string'
            ? payload.name.trim()
            : ''

          const remarks = typeof payload?.remarks === 'string'
            ? payload.remarks.trim()
            : ''
          const quantity = Number(payload?.quantity)
          const quantityUnit = payload?.quantityUnit
          const rate = Number(payload?.rate)
          const dateAdded = payload?.dateAdded

          if (
            !payload ||
            !name ||
            name.length > 100 ||
            (payload.remarks !== undefined && typeof payload.remarks !== 'string') ||
            remarks.length > 500 ||
            !Number.isFinite(quantity) ||
            quantity <= 0 ||
            !['kg', 'pieces'].includes(quantityUnit) ||
            !Number.isFinite(rate) ||
            rate <= 0 ||
            !isValidDateOnly(dateAdded)
          ) {
            sendJson(response, 400, {
              error: 'Enter an item name, quantity, unit, total rate, and valid date added.',
            })
            return
          }

          const item = await database.addItem({
            name,
            remarks,
            quantity,
            quantityUnit,
            rate,
            dateAdded,
          })

          sendJson(response, 201, item)
          return
        }

        if (
          url.pathname === '/api/food-items' &&
          request.method === 'POST'
        ) {
          const payload = await readJson(request)
          const name = typeof payload?.name === 'string'
            ? payload.name.trim()
            : ''
          const quantity = Number(payload?.quantity)
          const remarks = typeof payload?.remarks === 'string'
            ? payload.remarks.trim()
            : ''
          const rate = Number(payload?.rate)
          const dateAdded = payload?.dateAdded

          if (
            !payload ||
            !name ||
            name.length > 100 ||
            !Number.isFinite(quantity) ||
            !Number.isInteger(quantity) ||
            quantity <= 0 ||
            (payload.remarks !== undefined && typeof payload.remarks !== 'string') ||
            remarks.length > 500 ||
            !Number.isFinite(rate) ||
            rate <= 0 ||
            !isValidDateOnly(dateAdded)
          ) {
            sendJson(response, 400, {
              error: 'Enter a food item name, whole-number quantity, remarks up to 500 characters, valid rate, and valid date added.',
            })
            return
          }

          const foodItem = await database.addFoodItem({
            name,
            quantity,
            remarks,
            rate,
            dateAdded,
          })
          sendJson(response, 201, foodItem)
          return
        }

        const foodItemPath = url.pathname.match(
          /^\/api\/food-items\/([0-9a-f-]+)$/i
        )
        const foodItemId = foodItemPath?.[1] ?? (
          url.pathname === '/api/food-items'
            ? url.searchParams.get('id')
            : null
        )

        if (
          foodItemId &&
          request.method === 'DELETE' &&
          (url.pathname === '/api/food-items' || foodItemPath)
        ) {
          const removed = await database.removeFoodItem(foodItemId)

          if (!removed) {
            sendJson(response, 404, {
              error: 'Food item was not found.',
            })
            return
          }

          sendJson(response, 200, { deleted: true })
          return
        }

        // Delete item
        const itemPath = url.pathname.match(
          /^\/api\/items\/([0-9a-f-]+)$/i
        )
        const itemId = itemPath?.[1] ?? (
          url.pathname === '/api/items'
            ? url.searchParams.get('id')
            : null
        )

        if (
          itemId &&
          request.method === 'DELETE' &&
          (url.pathname === '/api/items' || itemPath)
        ) {
          const removed = await database.removeItem(itemId)

          if (!removed) {
            sendJson(response, 404, {
              error: 'Item was not found.',
            })
            return
          }

          sendJson(response, 200, { deleted: true })
          return
        }

        // Add employee
        if (
          url.pathname === '/api/employees' &&
          request.method === 'POST'
        ) {
          const payload = await readJson(request)

          const name = typeof payload?.name === 'string'
            ? payload.name.trim()
            : ''

          const role = typeof payload?.role === 'string'
            ? payload.role.trim()
            : ''

          if (
            !payload ||
            !name ||
            name.length > 100 ||
            !role ||
            role.length > 60
          ) {
            sendJson(response, 400, {
              error: 'Enter a valid employee name and role.',
            })
            return
          }

          const employee = await database.addEmployee({ name, role })

          sendJson(response, 201, employee)
          return
        }

        // Employee payment
        const paymentRoute = url.pathname.match(
          /^\/api\/employees\/([0-9a-f-]+)\/payments$/i
        )

        if (paymentRoute && request.method === 'POST') {
          const payload = await readJson(request)

          const amount = Number(payload?.amount)
          const paidOn = payload?.paidOn
          const remarks = typeof payload?.remarks === 'string'
            ? payload.remarks.trim()
            : ''

          if (
            !Number.isFinite(amount) ||
            amount <= 0 ||
            !isValidDateOnly(paidOn) ||
            (payload?.remarks !== undefined && typeof payload.remarks !== 'string') ||
            remarks.length > 500
          ) {
            sendJson(response, 400, {
              error: 'Enter a valid payment amount, date, and remarks up to 500 characters.',
            })
            return
          }

          const payment = await database.addEmployeePayment(
            paymentRoute[1],
            { amount, paidOn, remarks }
          )

          sendJson(response, 201, payment)
          return
        }

        // Delete employee
        const employeeId = url.pathname.match(
          /^\/api\/employees\/([0-9a-f-]+)$/i
        )?.[1]

        if (employeeId && request.method === 'DELETE') {
          const removed = await database.removeEmployee(employeeId)

          if (!removed) {
            sendJson(response, 404, {
              error: 'Employee was not found.',
            })
            return
          }

          sendJson(response, 200, { deleted: true })
          return
        }

        sendJson(response, 404, {
          error: 'Owner endpoint was not found.',
        })

        return
      }

      sendJson(response, 404, {
        error: 'API endpoint was not found.',
      })

    } catch (error) {
      console.error('Authentication/API error:', error)

      if (!response.headersSent) {
        sendJson(response, error.status ?? 500, {
          error: error.status
            ? error.message
            : 'The request could not be completed.',
        })
      } else {
        response.end()
      }
    }
  }
}

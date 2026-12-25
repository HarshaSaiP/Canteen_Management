
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { randomBytes, randomUUID, scryptSync } from 'node:crypto'
import test from 'node:test'
import { createAuthHandler, getTodayDateInIndia } from './auth.js'

test('server date uses India time regardless of the host timezone', () => {
  assert.equal(getTodayDateInIndia(new Date('2026-12-18T19:00:00.000Z')), '2026-12-19')
})

test('owner data requires a valid session and persists item changes', async (context) => {
  const password = 'safe-test-password'
  const salt = randomBytes(16)
  const data = { items: [], foodItems: [], employees: [], payments: [], weeklyMenu: [] }
  const sessions = new Map()

  const database = {
    async getOwnerData() {
      return structuredClone(data)
    },

    async saveWeeklyMenu(entries) {
      data.weeklyMenu = structuredClone(entries)
      return structuredClone(data.weeklyMenu)
    },

    async addItem(item) {
      const savedItem = {
        id: randomUUID(),
        ...item,
        createdAt: new Date().toISOString(),
      }
      data.items.unshift(savedItem)
      return savedItem
    },

    async removeItem(id) {
      const found = data.items.some((item) => item.id === id)
      data.items = data.items.filter((item) => item.id !== id)
      return found
    },

    async addFoodItem(foodItem) {
      const savedFoodItem = {
        id: randomUUID(),
        currency: 'INR',
        ...foodItem,
        createdAt: new Date().toISOString(),
      }
      data.foodItems.unshift(savedFoodItem)
      return savedFoodItem
    },

    async removeFoodItem(id) {
      const found = data.foodItems.some((foodItem) => foodItem.id === id)
      data.foodItems = data.foodItems.filter((foodItem) => foodItem.id !== id)
      return found
    },

    async addEmployee(employee) {
      const savedEmployee = {
        id: randomUUID(),
        currency: 'INR',
        ...employee,
      }
      data.employees.unshift(savedEmployee)
      return savedEmployee
    },

    async addEmployeePayment(employeeId, payment) {
      const savedPayment = {
        id: randomUUID(),
        employeeId,
        currency: 'INR',
        ...payment,
      }
      data.payments.unshift(savedPayment)
      return savedPayment
    },

    async removeEmployee(id) {
      const found = data.employees.some((employee) => employee.id === id)

      data.employees = data.employees.filter(
        (employee) => employee.id !== id,
      )

      data.payments = data.payments.filter(
        (payment) => payment.employeeId !== id,
      )

      return found
    },

    async createSession(session) {
      sessions.set(session.tokenHash, session)
      return session
    },

    async getSession(tokenHash) {
      const session = sessions.get(tokenHash)

      if (!session || new Date(session.expiresAt) <= new Date()) {
        return null
      }

      return session
    },

    async deleteSession(tokenHash) {
      sessions.delete(tokenHash)
    },
  }

  const server = createServer(
    createAuthHandler({
      env: {
        OWNER_USERNAME: 'Prabhu',
        OWNER_PASSWORD_SALT: salt.toString('hex'),
        OWNER_PASSWORD_HASH: scryptSync(password, salt, 64).toString('hex'),
        OWNER_SESSION_SECRET: randomBytes(32).toString('hex'),
      },
      database,
    }),
  )

  context.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
  })

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))

  const address = server.address()
  const baseUrl = `http://127.0.0.1:${address.port}`

  // Unauthenticated access should be rejected.
  const unauthorized = await fetch(`${baseUrl}/api/owner-data`)
  assert.equal(unauthorized.status, 401)
  const unauthorizedMenuSave = await fetch(`${baseUrl}/api/menu`, {
    method: 'PUT',
  })
  assert.equal(unauthorizedMenuSave.status, 401)

  // Incorrect password should be rejected.
  const invalidLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'Prabhu',
      password: 'wrong-password',
    }),
  })
  assert.equal(invalidLogin.status, 401)

  // Correct login should succeed.
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'Prabhu', password }),
  })

  assert.equal(login.status, 200)
  const loginPayload = await login.clone().json()
  assert.match(loginPayload.today, /^\d{4}-\d{2}-\d{2}$/)

  const setCookie = login.headers.get('set-cookie')
  assert.ok(setCookie, 'Login should return a session cookie')

  const cookie = setCookie.split(';')[0]

  const weeklyMenuEntries = ['Tiffin', 'Lunch', 'Dinner'].flatMap((meal) =>
    ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day) => ({
      meal,
      day,
      item: meal === 'Tiffin' && day === 'Monday' ? '  Idli  ' : '',
    })),
  )
  const saveWeeklyMenu = await fetch(`${baseUrl}/api/menu`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({ entries: weeklyMenuEntries }),
  })
  assert.equal(saveWeeklyMenu.status, 200)
  const savedWeeklyMenu = await saveWeeklyMenu.json()
  assert.equal(savedWeeklyMenu.entries.length, 21)
  assert.equal(
    savedWeeklyMenu.entries.find((entry) => entry.meal === 'Tiffin' && entry.day === 'Monday').item,
    'Idli',
  )

  const invalidWeeklyMenu = await fetch(`${baseUrl}/api/menu`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({ entries: weeklyMenuEntries.slice(1) }),
  })
  assert.equal(invalidWeeklyMenu.status, 400)

  // Add an item.
  const addItem = await fetch(`${baseUrl}/api/items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({
      name: 'Ragi flour',
      remarks: 'Fresh batch',
      quantity: '12.5',
      quantityUnit: 'kg',
      rate: '120',
      dateAdded: '2025-01-15',
    }),
  })

  assert.equal(addItem.status, 201)

  const createdItem = await addItem.json()

  assert.equal(createdItem.quantity, 12.5)
  assert.equal(createdItem.remarks, 'Fresh batch')
  assert.equal(createdItem.quantityUnit, 'kg')
  assert.equal(createdItem.rate, 120)
  assert.equal(createdItem.dateAdded, '2025-01-15')

  const addFoodItem = await fetch(`${baseUrl}/api/food-items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({
      name: 'Vegetable biryani',
      quantity: '25',
      remarks: 'Served hot',
      rate: '80',
      dateAdded: '2026-12-14',
    }),
  })

  assert.equal(addFoodItem.status, 201)
  const createdFoodItem = await addFoodItem.json()
  assert.equal(createdFoodItem.name, 'Vegetable biryani')
  assert.equal(createdFoodItem.quantity, 25)
  assert.equal(createdFoodItem.remarks, 'Served hot')
  assert.equal(createdFoodItem.rate, 80)
  assert.equal(createdFoodItem.dateAdded, '2026-12-14')

  const invalidFoodItem = await fetch(`${baseUrl}/api/food-items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({
      name: ' ',
      quantity: 0,
      rate: 0,
    }),
  })

  assert.equal(invalidFoodItem.status, 400)

  const fractionalFoodItem = await fetch(`${baseUrl}/api/food-items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({
      name: 'Fractional quantity',
      quantity: 2.5,
      rate: 80,
      dateAdded: '2026-12-14',
    }),
  })

  assert.equal(fractionalFoodItem.status, 400)

  const invalidDateFoodItem = await fetch(`${baseUrl}/api/food-items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({
      name: 'Invalid date',
      quantity: 2,
      rate: 80,
      dateAdded: '2026-02-31',
    }),
  })

  assert.equal(invalidDateFoodItem.status, 400)

  const addPiecesItem = await fetch(`${baseUrl}/api/items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({
      name: 'Samosa',
      quantity: '8',
      quantityUnit: 'pieces',
      rate: '80',
      dateAdded: '2025-01-16',
    }),
  })

  assert.equal(addPiecesItem.status, 201)
  const createdPiecesItem = await addPiecesItem.json()
  assert.equal(createdPiecesItem.quantity, 8)
  assert.equal(createdPiecesItem.quantityUnit, 'pieces')

  const invalidQuantityUnitItem = await fetch(`${baseUrl}/api/items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({
      name: 'Invalid unit',
      quantity: 1,
      quantityUnit: 'bags',
      rate: 10,
      dateAdded: '2025-01-15',
    }),
  })

  assert.equal(invalidQuantityUnitItem.status, 400)

  const invalidRemarksItem = await fetch(`${baseUrl}/api/items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({
      name: 'Long remarks',
      remarks: 'x'.repeat(501),
      quantity: 1,
      quantityUnit: 'kg',
      rate: 10,
      dateAdded: '2025-01-15',
    }),
  })

  assert.equal(invalidRemarksItem.status, 400)

  // Invalid dates should be rejected.
  const invalidDateItem = await fetch(`${baseUrl}/api/items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({
      name: 'Invalid date',
      quantity: 1,
      quantityUnit: 'kg',
      rate: 10,
      dateAdded: '2025-02-31',
    }),
  })

  assert.equal(invalidDateItem.status, 400)

  // Verify owner data.
  const ownerData = await fetch(`${baseUrl}/api/owner-data`, {
    headers: { Cookie: cookie },
  })

  const ownerDataPayload = await ownerData.json()
  assert.match(ownerDataPayload.today, /^\d{4}-\d{2}-\d{2}$/)
  delete ownerDataPayload.today
  assert.deepEqual(ownerDataPayload, {
    items: [createdPiecesItem, createdItem],
    foodItems: [createdFoodItem],
    employees: [],
    payments: [],
    weeklyMenu: savedWeeklyMenu.entries,
  })

  const removeItem = await fetch(
    `${baseUrl}/api/items?id=${createdPiecesItem.id}`,
    {
      method: 'DELETE',
      headers: { Cookie: cookie },
    },
  )

  assert.equal(removeItem.status, 200)
  assert.deepEqual(await removeItem.json(), { deleted: true })

  const missingItemRemoval = await fetch(
    `${baseUrl}/api/items?id=${createdPiecesItem.id}`,
    {
      method: 'DELETE',
      headers: { Cookie: cookie },
    },
  )

  assert.equal(missingItemRemoval.status, 404)

  const ownerDataAfterItemRemoval = await fetch(`${baseUrl}/api/owner-data`, {
    headers: { Cookie: cookie },
  })

  const ownerDataAfterItemRemovalPayload = await ownerDataAfterItemRemoval.json()
  assert.match(ownerDataAfterItemRemovalPayload.today, /^\d{4}-\d{2}-\d{2}$/)
  delete ownerDataAfterItemRemovalPayload.today
  assert.deepEqual(ownerDataAfterItemRemovalPayload, {
    items: [createdItem],
    foodItems: [createdFoodItem],
    employees: [],
    payments: [],
    weeklyMenu: savedWeeklyMenu.entries,
  })

  // Add an employee.
  const addEmployee = await fetch(`${baseUrl}/api/employees`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
    },
    body: JSON.stringify({
      name: 'Asha',
      role: 'Production',
    }),
  })

  assert.equal(addEmployee.status, 201)

  const createdEmployee = await addEmployee.json()

  assert.equal(createdEmployee.name, 'Asha')
  assert.equal(createdEmployee.role, 'Production')

  // Add an employee payment.
  const addPayment = await fetch(
    `${baseUrl}/api/employees/${createdEmployee.id}/payments`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        amount: '10000',
        paidOn: '2025-01-31',
        remarks: 'January advance',
      }),
    },
  )

  assert.equal(addPayment.status, 201)
  const createdPayment = await addPayment.json()
  assert.equal(createdPayment.remarks, 'January advance')

  const invalidRemarksPayment = await fetch(
    `${baseUrl}/api/employees/${createdEmployee.id}/payments`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({
        amount: '5000',
        paidOn: '2025-02-01',
        remarks: 'x'.repeat(501),
      }),
    },
  )

  assert.equal(invalidRemarksPayment.status, 400)

  // Remove the employee.
  const removeEmployee = await fetch(
    `${baseUrl}/api/employees/${createdEmployee.id}`,
    {
      method: 'DELETE',
      headers: { Cookie: cookie },
    },
  )

  assert.equal(removeEmployee.status, 200)

  const ownerDataAfterRemoval = await fetch(
    `${baseUrl}/api/owner-data`,
    {
      headers: { Cookie: cookie },
    },
  )

  const ownerDataAfterRemovalPayload = await ownerDataAfterRemoval.json()
  assert.match(ownerDataAfterRemovalPayload.today, /^\d{4}-\d{2}-\d{2}$/)
  delete ownerDataAfterRemovalPayload.today
  assert.deepEqual(ownerDataAfterRemovalPayload, {
    items: [createdItem],
    foodItems: [createdFoodItem],
    employees: [],
    payments: [],
    weeklyMenu: savedWeeklyMenu.entries,
  })

  const removeFoodItem = await fetch(
    `${baseUrl}/api/food-items?id=${createdFoodItem.id}`,
    {
      method: 'DELETE',
      headers: { Cookie: cookie },
    },
  )

  assert.equal(removeFoodItem.status, 200)
  assert.deepEqual(await removeFoodItem.json(), { deleted: true })

  const missingFoodItemRemoval = await fetch(
    `${baseUrl}/api/food-items?id=${createdFoodItem.id}`,
    {
      method: 'DELETE',
      headers: { Cookie: cookie },
    },
  )

  assert.equal(missingFoodItemRemoval.status, 404)

  const ownerDataAfterFoodItemRemoval = await fetch(
    `${baseUrl}/api/owner-data`,
    {
      headers: { Cookie: cookie },
    },
  )

  const ownerDataAfterFoodItemRemovalPayload = await ownerDataAfterFoodItemRemoval.json()
  assert.match(ownerDataAfterFoodItemRemovalPayload.today, /^\d{4}-\d{2}-\d{2}$/)
  delete ownerDataAfterFoodItemRemovalPayload.today
  assert.deepEqual(ownerDataAfterFoodItemRemovalPayload, {
    items: [createdItem],
    foodItems: [],
    employees: [],
    payments: [],
    weeklyMenu: savedWeeklyMenu.entries,
  })

  // Logout should invalidate the session.
  await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookie },
  })

  const loggedOut = await fetch(`${baseUrl}/api/owner-data`, {
    headers: { Cookie: cookie },
  })

  assert.equal(loggedOut.status, 401)
})

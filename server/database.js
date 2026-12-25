
import { createClient } from '@supabase/supabase-js'

function mapItem(item) {
  return {
    id: item.id,
    name: item.name,
    remarks: item.remarks ?? '',
    quantity: Number(item.weight_kg),
    quantityUnit: item.quantity_unit,
    rate: Number(item.total_rate),
    dateAdded: item.date_added,
    createdAt: item.created_at,
  }
}

function mapFoodItem(foodItem) {
  return {
    id: foodItem.id,
    name: foodItem.name,
    quantity: Number(foodItem.quantity),
    remarks: foodItem.remarks ?? '',
    rate: Number(foodItem.rate),
    dateAdded: foodItem.date_added,
    currency: foodItem.currency,
    createdAt: foodItem.created_at,
  }
}

function mapEmployee(employee) {
  return {
    id: employee.id,
    name: employee.name,
    role: employee.role,
    currency: employee.currency,
    createdAt: employee.created_at,
  }
}

function mapPayment(payment) {
  return {
    id: payment.id,
    employeeId: payment.employee_id,
    amount: Number(payment.amount),
    currency: payment.currency,
    paidOn: payment.paid_on,
    remarks: payment.remarks ?? '',
    createdAt: payment.created_at,
  }
}

export function createOwnerDatabase(env = process.env) {
  let supabaseClient

  function getClient() {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      throw Object.assign(
        new Error('Supabase is not configured.'),
        { status: 503 }
      )
    }

    if (!supabaseClient) {
      supabaseClient = createClient(
        env.SUPABASE_URL,
        env.SUPABASE_SERVICE_ROLE_KEY,
        {
          auth: {
            autoRefreshToken: false,
            detectSessionInUrl: false,
            persistSession: false,
          },
        }
      )
    }

    return supabaseClient
  }

  async function getResult(query) {
    const { data, error } = await query

    if (error) {
      console.error(
        'Supabase database request failed:',
        error.message
      )

      throw Object.assign(
        new Error('Could not complete the Supabase database request.'),
        { status: 502 }
      )
    }

    return data
  }

  return {
    // Get all canteen data
    async getOwnerData() {
      const supabase = getClient()

      const [items, foodItems, employees, payments, weeklyMenu] = await Promise.all([
        getResult(
          supabase.from('items')
            .select('id,name,remarks,weight_kg,quantity_unit,total_rate,date_added,created_at')
            .order('date_added', { ascending: false })
            .order('created_at', { ascending: false })
        ),

        getResult(
          supabase.from('food_items')
            .select('id,name,quantity,remarks,rate,date_added,currency,created_at')
            .order('date_added', { ascending: false })
            .order('created_at', { ascending: false })
        ),

        getResult(
          supabase.from('employees')
            .select('id,name,role,currency,created_at')
            .order('created_at', { ascending: false })
        ),

        getResult(
          supabase.from('employee_payments')
            .select('id,employee_id,amount,currency,paid_on,remarks,created_at')
            .order('paid_on', { ascending: false })
            .order('created_at', { ascending: false })
        ),

        getResult(
          supabase.from('weekly_menu')
            .select('weekday,meal,item')
        ),
      ])

      return {
        items: items.map(mapItem),
        foodItems: foodItems.map(mapFoodItem),
        employees: employees.map(mapEmployee),
        payments: payments.map(mapPayment),
        weeklyMenu: weeklyMenu.map(({ weekday, meal, item }) => ({
          day: weekday,
          meal,
          item,
        })),
      }
    },

    async saveWeeklyMenu(entries) {
      const supabase = getClient()
      const savedEntries = await getResult(
        supabase.from('weekly_menu')
          .upsert(entries.map(({ day, meal, item }) => ({
            weekday: day,
            meal,
            item,
          })), { onConflict: 'weekday,meal' })
          .select('weekday,meal,item')
      )

      return savedEntries.map(({ weekday, meal, item }) => ({
        day: weekday,
        meal,
        item,
      }))
    },

    // Add an item
    async addItem({ name, remarks, quantity, quantityUnit, rate, dateAdded }) {
      const supabase = getClient()

      const item = await getResult(
        supabase.from('items').insert({
          name,
          remarks,
          weight_kg: quantity,
          quantity_unit: quantityUnit,
          total_rate: rate,
          date_added: dateAdded,
        }).select(
          'id,name,remarks,weight_kg,quantity_unit,total_rate,date_added,created_at'
        ).single()
      )

      return mapItem(item)
    },

    async addFoodItem({ name, quantity, remarks, rate, dateAdded }) {
      const supabase = getClient()

      const foodItem = await getResult(
        supabase.from('food_items').insert({
          name,
          quantity,
          remarks,
          rate,
          date_added: dateAdded,
          currency: 'INR',
        }).select(
          'id,name,quantity,remarks,rate,date_added,currency,created_at'
        ).single()
      )

      return mapFoodItem(foodItem)
    },

    async removeFoodItem(id) {
      const supabase = getClient()

      const foodItem = await getResult(
        supabase.from('food_items')
          .delete()
          .eq('id', id)
          .select('id')
          .maybeSingle()
      )

      return Boolean(foodItem)
    },

    // Remove an item entry
    async removeItem(id) {
      const supabase = getClient()

      const item = await getResult(
        supabase.from('items')
          .delete()
          .eq('id', id)
          .select('id')
          .maybeSingle()
      )

      return Boolean(item)
    },

    // Add an employee
    async addEmployee({ name, role }) {
      const supabase = getClient()

      const employee = await getResult(
        supabase.from('employees').insert({
          name,
          role,
          currency: 'INR',
        }).select(
          'id,name,role,currency,created_at'
        ).single()
      )

      return mapEmployee(employee)
    },

    // Remove an employee
    async removeEmployee(id) {
      const supabase = getClient()

      const employee = await getResult(
        supabase.from('employees')
          .delete()
          .eq('id', id)
          .select('id')
          .maybeSingle()
      )

      return Boolean(employee)
    },

    // Add employee payment
    async addEmployeePayment(employeeId, { amount, paidOn, remarks }) {
      const supabase = getClient()

      const payment = await getResult(
        supabase.from('employee_payments').insert({
          employee_id: employeeId,
          amount,
          currency: 'INR',
          paid_on: paidOn,
          remarks,
        }).select(
          'id,employee_id,amount,currency,paid_on,remarks,created_at'
        ).single()
      )

      return mapPayment(payment)
    },

    // Create persistent login session
    async createSession({ tokenHash, username, expiresAt }) {
      const supabase = getClient()

      return await getResult(
        supabase.from('owner_sessions').insert({
          token_hash: tokenHash,
          username,
          expires_at: expiresAt,
        })
      )
    },

    // Validate and retrieve login session
    async getSession(tokenHash) {
      const supabase = getClient()

      return await getResult(
        supabase.from('owner_sessions')
          .select('token_hash,username,expires_at')
          .eq('token_hash', tokenHash)
          .gt('expires_at', new Date().toISOString())
          .maybeSingle()
      )
    },

    // Delete login session
    async deleteSession(tokenHash) {
      const supabase = getClient()

      return await getResult(
        supabase.from('owner_sessions')
          .delete()
          .eq('token_hash', tokenHash)
      )
    },
  }
}

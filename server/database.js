import { createClient } from '@supabase/supabase-js'

function mapItem(item) {
  return {
    id: item.id,
    name: item.name,
    weightKg: Number(item.weight_kg),
    rate: Number(item.total_rate),
    dateAdded: item.date_added,
    createdAt: item.created_at,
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
    createdAt: payment.created_at,
  }
}

export function createOwnerDatabase(env = process.env) {
  let supabaseClient

  function getClient() {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      throw Object.assign(new Error('Supabase is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local.'), {
        status: 503,
      })
    }

    if (!supabaseClient) {
      supabaseClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: {
          autoRefreshToken: false,
          detectSessionInUrl: false,
          persistSession: false,
        },
      })
    }
    return supabaseClient
  }

  async function getResult(query) {
    const { data, error } = await query
    if (error) {
      console.error('Supabase database request failed:', error.message)
      throw Object.assign(new Error('Could not complete the Supabase database request.'), { status: 502 })
    }
    return data
  }

  return {
    async getOwnerData() {
      const supabase = getClient()
      const [items, employees, payments] = await Promise.all([
        getResult(supabase.from('items').select('id,name,weight_kg,total_rate,date_added,created_at')
          .order('date_added', { ascending: false }).order('created_at', { ascending: false })),
        getResult(supabase.from('employees').select('id,name,role,currency,created_at')
          .order('created_at', { ascending: false })),
        getResult(supabase.from('employee_payments').select('id,employee_id,amount,currency,paid_on,created_at')
          .order('paid_on', { ascending: false }).order('created_at', { ascending: false })),
      ])
      return {
        items: items.map(mapItem),
        employees: employees.map(mapEmployee),
        payments: payments.map(mapPayment),
      }
    },

    async addItem({ name, weightKg, rate, dateAdded }) {
      const supabase = getClient()
      const item = await getResult(supabase.from('items').insert({
        name,
        weight_kg: weightKg,
        total_rate: rate,
        date_added: dateAdded,
      }).select('id,name,weight_kg,total_rate,date_added,created_at').single())
      return mapItem(item)
    },

    async addEmployee({ name, role }) {
      const supabase = getClient()
      const employee = await getResult(supabase.from('employees').insert({
        name,
        role,
        currency: 'INR',
      }).select('id,name,role,currency,created_at').single())
      return mapEmployee(employee)
    },

    async removeEmployee(id) {
      const supabase = getClient()
      const employee = await getResult(supabase.from('employees').delete().eq('id', id).select('id').maybeSingle())
      return Boolean(employee)
    },

    async addEmployeePayment(employeeId, { amount, paidOn }) {
      const supabase = getClient()
      const payment = await getResult(supabase.from('employee_payments').insert({
        employee_id: employeeId,
        amount,
        currency: 'INR',
        paid_on: paidOn,
      }).select('id,employee_id,amount,currency,paid_on,created_at').single())
      return mapPayment(payment)
    },
  }
}

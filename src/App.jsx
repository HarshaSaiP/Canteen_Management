import { useCallback, useEffect, useRef, useState } from 'react'
import shLogo from '../Logo/SH Logo.png'
import shTitle from '../Logo/SH Title.png'
import './App.css'

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  const payload = await response.json()
  if (!response.ok) {
    const error = new Error(payload.error || 'The request could not be completed.')
    error.status = response.status
    throw error
  }
  return payload
}

function getTodayDateInputValue() {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 10)
}

function formatAddedDate(dateValue) {
  const date = new Date(`${dateValue.slice(0, 10)}T00:00:00`)
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function formatCurrency(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount)
}

function formatCompactCurrency(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount)
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const COPYRIGHT_YEAR = new Date().getFullYear()

function ExpenditureCharts({ items }) {
  const [itemLimit, setItemLimit] = useState('10')
  const [monthFilter, setMonthFilter] = useState('all')
  const [currentDate] = useState(() => new Date())
  const today = getTodayDateInputValue()
  const currentYear = currentDate.getFullYear()
  const latestDatedItem = items.reduce((latest, item) => {
    const date = String(item.dateAdded ?? item.createdAt ?? '').slice(0, 10)
    if (!/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date) || date > today) return latest
    return !latest || date > latest.date ? { item, date } : latest
  }, null)
  const selectedMonthIndex = currentYear * 12 + currentDate.getMonth() - Number(monthFilter)
  const selectedYearMonth = monthFilter === 'all'
    ? ''
    : `${Math.floor(selectedMonthIndex / 12)}-${String(selectedMonthIndex % 12 + 1).padStart(2, '0')}`
  const filteredItems = monthFilter === 'all'
    ? items
    : items.filter((item) => {
      const date = String(item.dateAdded ?? item.createdAt ?? '').slice(0, 10)
      return /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date) && date.slice(0, 7) === selectedYearMonth
    })
  const expendituresByItem = [...filteredItems.reduce((totals, item) => {
    const name = String(item.name ?? '').trim()
    const amount = Number(item.rate)
    if (!name || !Number.isFinite(amount)) return totals

    const key = name.toLocaleLowerCase()
    const existing = totals.get(key)
    totals.set(key, {
      name: existing?.name ?? name,
      amount: (existing?.amount ?? 0) + amount,
    })
    return totals
  }, new Map()).values()]
    .sort((left, right) => right.amount - left.amount || left.name.localeCompare(right.name))
  const visibleExpenditures = itemLimit === 'all'
    ? expendituresByItem
    : expendituresByItem.slice(0, Number(itemLimit))

  const itemYears = items
    .map((item) => String(item.dateAdded ?? item.createdAt ?? '').slice(0, 10))
    .filter((date) => /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date))
    .map((date) => Number(date.slice(0, 4)))
  const trendYear = itemYears.length > 0 ? Math.max(...itemYears) : currentYear
  const monthlyTotals = Array(12).fill(0)
  items.forEach((item) => {
    const date = String(item.dateAdded ?? item.createdAt ?? '').slice(0, 10)
    if (!/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date) || Number(date.slice(0, 4)) !== trendYear) return

    const amount = Number(item.rate)
    if (Number.isFinite(amount)) monthlyTotals[Number(date.slice(5, 7)) - 1] += amount
  })

  const chartLeft = 86
  const chartRight = 700
  const chartTop = 30
  const chartBottom = 330
  const maxMonthlyTotal = Math.max(...monthlyTotals, 1)
  const monthlyPoints = monthlyTotals.map((amount, index) => {
    const x = chartLeft + (chartRight - chartLeft) * index / (monthlyTotals.length - 1)
    const y = chartBottom - (chartBottom - chartTop) * amount / maxMonthlyTotal
    return `${x},${y}`
  }).join(' ')

  return (
    <section className="expenditure-charts" aria-label="Expenditure charts">
      <article className="expenditure-chart">
        <div className="expenditure-chart-heading">
          <div>
            <h2>Top items by expenditure</h2>
            <p>Total purchase amount by item</p>
          </div>
          <div className="chart-controls">
            <label className="chart-limit-control">
              <span>Show</span>
              <select
                aria-label="Number of items to show"
                onChange={(event) => setItemLimit(event.target.value)}
                value={itemLimit}
              >
                <option value="10">Top 10</option>
                <option value="15">Top 15</option>
                <option value="20">Top 20</option>
                <option value="all">All items</option>
              </select>
            </label>
            <label className="chart-limit-control">
              <span>Period</span>
              <select
                aria-label="Filter expenditure by month"
                onChange={(event) => setMonthFilter(event.target.value)}
                value={monthFilter}
              >
                <option value="0">This month</option>
                <option value="1">Previous month</option>
                <option value="2">Month before previous month</option>
                <option value="all">All months</option>
              </select>
            </label>
          </div>
        </div>
        {visibleExpenditures.length > 0 ? (
          <ol className="expenditure-bar-list">
            {visibleExpenditures.map((item) => {
              const maxAmount = expendituresByItem[0].amount
              const width = maxAmount > 0 ? `${item.amount / maxAmount * 100}%` : '0%'
              return (
                <li className="expenditure-bar-row" key={item.name.toLocaleLowerCase()}>
                  <span className="expenditure-item-name" title={item.name}>{item.name}</span>
                  <span className="expenditure-bar-track" aria-hidden="true">
                    <span className="expenditure-bar" style={{ width }} />
                  </span>
                  <strong className="expenditure-item-amount">{formatCurrency(item.amount)}</strong>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="chart-empty-state">Add items to see expenditure by item.</p>
        )}
      </article>

      <article className="expenditure-chart">
        <div className="expenditure-chart-heading">
          <div>
            <h2>Monthly expenditure trend</h2>
            <p>Total item purchases in {trendYear}</p>
          </div>
        </div>
        {items.length > 0 ? (
          <svg
            aria-label={`Monthly item expenditure trend for ${trendYear}`}
            className="monthly-trend-chart"
            role="img"
            viewBox="0 0 720 400"
          >
            {[0, 1, 2, 3, 4].map((tick) => {
              const amount = maxMonthlyTotal * tick / 4
              const y = chartBottom - (chartBottom - chartTop) * tick / 4
              return (
                <g key={tick}>
                  <line className="chart-grid-line" x1={chartLeft} x2={chartRight} y1={y} y2={y} />
                  <text className="chart-axis-label" textAnchor="end" x={chartLeft - 8} y={y + 4}>
                    {formatCompactCurrency(amount)}
                  </text>
                </g>
              )
            })}
            <polyline className="monthly-trend-line" points={monthlyPoints} />
            {monthlyTotals.map((amount, index) => {
              const x = chartLeft + (chartRight - chartLeft) * index / (monthlyTotals.length - 1)
              const y = chartBottom - (chartBottom - chartTop) * amount / maxMonthlyTotal
              return (
                <g key={index}>
                  <circle className="monthly-trend-point" cx={x} cy={y} r="5">
                    <title>{`${MONTH_NAMES[index]}: ${formatCurrency(amount)}`}</title>
                  </circle>
                  <text className="chart-axis-label chart-month-label" textAnchor="middle" x={x} y="375">
                    {MONTH_LABELS[index]}
                  </text>
                </g>
              )
            })}
          </svg>
        ) : (
          <p className="chart-empty-state">Add items to see the monthly expenditure trend.</p>
        )}
      </article>
      {latestDatedItem && (
        <article className="latest-item-bar" aria-label="Latest item addition">
          <span className="latest-item-label">Latest addition</span>
          <strong className="latest-item-name">{latestDatedItem.item.name}</strong>
          <time className="latest-item-date" dateTime={latestDatedItem.date}>
            {formatAddedDate(latestDatedItem.date)}
          </time>
        </article>
      )}
    </section>
  )
}

async function downloadPdfReport({ title, fileName, headers, rows, totalLabel }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const document = new jsPDF()
  document.setFontSize(18)
  document.setTextColor(41, 58, 47)
  document.text('Sri Harsha Ruchiram', 14, 20)
  document.setFontSize(11)
  document.setTextColor(100, 114, 97)
  document.text(title, 14, 28)
  autoTable(document, {
    startY: 34,
    head: [headers],
    body: rows,
    headStyles: { fillColor: [40, 82, 58] },
    alternateRowStyles: { fillColor: [247, 245, 236] },
    styles: { fontSize: 10, cellPadding: 3 },
    margin: { left: 14, right: 14 },
  })
  if (totalLabel) {
    let totalY = document.lastAutoTable.finalY + 10
    if (totalY > document.internal.pageSize.getHeight() - 14) {
      document.addPage()
      totalY = 20
    }
    document.setFont('helvetica', 'bold')
    document.setFontSize(11)
    document.setTextColor(41, 58, 47)
    document.text(totalLabel, 196, totalY, { align: 'right' })
  }
  document.save(fileName)
}

function BrandMark() {
  return (
    <>
      <img alt="" className="brand-mark" src={shLogo} />
      <img alt="" className="brand-title" src={shTitle} />
    </>
  )
}

function LoginPage({ onLogin }) {
  const [showPassword, setShowPassword] = useState(false)
  const [notice, setNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setNotice('')
    setIsSubmitting(true)
    const formData = new FormData(event.currentTarget)

    try {
      await onLogin({
        username: formData.get('username'),
        password: formData.get('password'),
      })
    } catch (error) {
      setNotice(error.message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="page-shell">
      <section className="login-card" aria-label="Owner sign in">
        <aside className="welcome-panel">
          <a className="brand" href="/" aria-label="Sri Harsha Ruchiram home">
            <BrandMark />
          </a>

          <div className="welcome-copy">
            <p className="eyebrow">GOOD FOOD, GOOD TO GO</p>
            <h1>From our kitchens to your table.</h1>
            <p className="welcome-description">
              We make and distribute quality food products, with care at every step.
            </p>
          </div>

          <div className="food-art" aria-hidden="true">
            <div className="ingredient-ring ring-one" />
            <div className="ingredient-ring ring-two" />
            <div className="ingredient-sun" />
            <span className="ingredient-dot dot-one" />
            <span className="ingredient-dot dot-two" />
            <span className="ingredient-dot dot-three" />
            <svg className="bowl-illustration" viewBox="0 0 180 140" fill="none">
              <path d="M25 75h130c-4 35-27 53-65 53S29 110 25 75Z" fill="#F2D9A2" />
              <path d="M25 75c0-22 29-40 65-40s65 18 65 40H25Z" fill="#F7F2DF" />
              <path d="M25 75h130" stroke="#D18A43" strokeLinecap="round" strokeWidth="4" />
              <path d="M62 65c-3-15 3-27 13-34M88 64c-4-18 2-31 13-42M112 66c-1-12 5-22 14-29" stroke="#7DAD76" strokeLinecap="round" strokeWidth="6" />
              <path d="M65 52c-12-2-19-9-21-19 13 0 22 5 25 16M92 43c-12-3-18-11-18-22 13 2 21 9 22 19M116 54c-10-2-15-8-16-17 11 1 18 6 19 14" fill="#8DBB7C" />
              <path d="M50 104h80" stroke="#D18A43" strokeLinecap="round" strokeWidth="3" opacity=".55" />
              <path d="M61 114h58" stroke="#D18A43" strokeLinecap="round" strokeWidth="3" opacity=".35" />
            </svg>
            <span className="ingredient-spark spark-one">✦</span>
            <span className="ingredient-spark spark-two">✧</span>
          </div>

          <p className="panel-footer">Made with care. Delivered with pride.</p>
        </aside>

        <div className="form-panel">
          <div className="mobile-brand" aria-hidden="true">
            <BrandMark />
          </div>

          <div className="form-heading">
            <p className="eyebrow">OWNER ACCESS</p>
            <h2>Welcome back</h2>
            <p>Manage your items, employees, and daily operations.</p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="username">Username</label>
            <input
              autoComplete="username"
              id="username"
              name="username"
              placeholder="Enter your username"
              required
              type="text"
            />

            <label htmlFor="password">Password</label>
            <div className="password-input">
              <input
                autoComplete="current-password"
                id="password"
                name="password"
                placeholder="Enter your password"
                required
                type={showPassword ? 'text' : 'password'}
              />
              <button
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                type="button"
              >
                {showPassword ? (
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                    <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c5.2 0 8.5 5.2 8.5 7s-1.1 3.2-2.8 4.7M6.2 6.2C3.9 7.7 2.5 10.4 2.5 12c0 1.8 3.3 7 9.5 7 1.1 0 2.1-.2 3-.5" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M2.5 12s3.3-7 9.5-7 9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>

            <button className="submit-button" disabled={isSubmitting} type="submit">
              {isSubmitting ? 'Signing in…' : 'Sign in'} <span aria-hidden="true">→</span>
            </button>
            {notice && (
              <p className="form-notice" role="alert">
                {notice}
              </p>
            )}
          </form>

          <p className="terms">Secure owner access for Sri Harsha Ruchiram.</p>
        </div>
      </section>
      <p className="page-caption">Making good food travel further.</p>
    </main>
  )
}

function OwnerDashboard({ onSignOut }) {
  const [activeOption, setActiveOption] = useState('')
  const [items, setItems] = useState([])
  const [employees, setEmployees] = useState([])
  const [payments, setPayments] = useState([])
  const [itemName, setItemName] = useState('')
  const [itemQuantityUnit, setItemQuantityUnit] = useState('kg')
  const [showItemNameSuggestions, setShowItemNameSuggestions] = useState(false)
  const [itemSearch, setItemSearch] = useState('')
  const [expandedItemName, setExpandedItemName] = useState('')
  const [expandedEmployeeId, setExpandedEmployeeId] = useState('')
  const [selectedItem, setSelectedItem] = useState('')
  const [dateFilterStart, setDateFilterStart] = useState('')
  const [dateFilterEnd, setDateFilterEnd] = useState('')
  const [isDownloadingItemsPdf, setIsDownloadingItemsPdf] = useState(false)
  const [pendingItem, setPendingItem] = useState(null)
  const [isSavingItem, setIsSavingItem] = useState(false)
  const [pendingItemRemoval, setPendingItemRemoval] = useState(null)
  const [isRemovingItem, setIsRemovingItem] = useState(false)
  const [pendingEmployeeRemoval, setPendingEmployeeRemoval] = useState(null)
  const [isRemovingEmployee, setIsRemovingEmployee] = useState(false)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const addItemFormRef = useRef(null)
  const itemConfirmationDialogRef = useRef(null)
  const itemRemovalDialogRef = useRef(null)
  const employeeRemovalDialogRef = useRef(null)

  const itemNames = [...new Map(items.map((item) => [item.name.toLocaleLowerCase(), item.name])).values()]
    .sort((left, right) => left.localeCompare(right))
  const normalizedItemName = itemName.trim().toLocaleLowerCase()
  const matchingItemNames = normalizedItemName
    ? itemNames.filter((name) => name.toLocaleLowerCase().startsWith(normalizedItemName)).slice(0, 6)
    : []
  const shouldShowItemNameSuggestions = showItemNameSuggestions && matchingItemNames.length > 0
  const exactItemMatch = itemNames.find((name) => name.toLocaleLowerCase() === normalizedItemName)
  const existingItem = exactItemMatch
    ? items.find((item) => item.name.toLocaleLowerCase() === exactItemMatch.toLocaleLowerCase())
    : null
  const normalizedItemSearch = itemSearch.trim().toLocaleLowerCase()
  const isDateRangeInvalid = Boolean(
    dateFilterStart && dateFilterEnd && dateFilterStart > dateFilterEnd,
  )
  const filteredItems = items.filter((item) => {
    const itemDate = String(item.dateAdded ?? item.createdAt ?? '').slice(0, 10)
    const matchesSearch = item.name.toLocaleLowerCase().includes(normalizedItemSearch)
    const matchesSelectedItem = !selectedItem
      || item.name.toLocaleLowerCase() === selectedItem.toLocaleLowerCase()
    const matchesDate = !isDateRangeInvalid
      && (!dateFilterStart || itemDate >= dateFilterStart)
      && (!dateFilterEnd || itemDate <= dateFilterEnd)

    return matchesSearch && matchesSelectedItem && matchesDate
  })
  const filteredItemsTotal = filteredItems.reduce((total, item) => total + item.rate, 0)
  const groupedItems = [...filteredItems.reduce((groups, item) => {
    const key = `${item.name.toLocaleLowerCase()}:${item.quantityUnit}`
    const existingGroup = groups.get(key)
    if (existingGroup) {
      existingGroup.quantity += item.quantity
      existingGroup.rate += item.rate
      existingGroup.additions.push(item)
    } else {
      groups.set(key, {
        key,
        name: item.name,
        quantity: item.quantity,
        quantityUnit: item.quantityUnit,
        rate: item.rate,
        additions: [item],
      })
    }
    return groups
  }, new Map()).values()]

  useEffect(() => {
    const dialog = itemConfirmationDialogRef.current
    if (!dialog) return
    if (pendingItem && !dialog.open) dialog.showModal()
    if (!pendingItem && dialog.open) dialog.close()
  }, [pendingItem])

  useEffect(() => {
    const dialog = itemRemovalDialogRef.current
    if (!dialog) return
    if (pendingItemRemoval && !dialog.open) dialog.showModal()
    if (!pendingItemRemoval && dialog.open) dialog.close()
  }, [pendingItemRemoval])

  useEffect(() => {
    const dialog = employeeRemovalDialogRef.current
    if (!dialog) return
    if (pendingEmployeeRemoval && !dialog.open) dialog.showModal()
    if (!pendingEmployeeRemoval && dialog.open) dialog.close()
  }, [pendingEmployeeRemoval])

  async function downloadItemsPdf() {
    setError('')
    setIsDownloadingItemsPdf(true)
    try {
      const sortedItems = [...filteredItems].sort((left, right) => {
        const leftDate = String(left.dateAdded ?? left.createdAt ?? '').slice(0, 10)
        const rightDate = String(right.dateAdded ?? right.createdAt ?? '').slice(0, 10)
        return rightDate.localeCompare(leftDate)
      })
      const pdfCurrencyFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })
      await downloadPdfReport({
        title: 'Items purchase report',
        fileName: 'sri-harsha-ruchiram-items.pdf',
        headers: ['Item', 'Date purchased', 'Quantity', 'Price'],
        rows: sortedItems.map((item) => [
          item.name,
          formatAddedDate(item.dateAdded ?? item.createdAt),
          `${item.quantity} ${item.quantityUnit}`,
          `INR ${pdfCurrencyFormatter.format(item.rate)}`,
        ]),
        totalLabel: `Total amount: INR ${pdfCurrencyFormatter.format(filteredItemsTotal)}`,
      })
    } catch (downloadError) {
      const message = downloadError instanceof Error ? downloadError.message : 'An unexpected error occurred.'
      setError(`Could not download the PDF: ${message}`)
    } finally {
      setIsDownloadingItemsPdf(false)
    }
  }

  const handleRequestError = useCallback((requestError) => {
    if (requestError.status === 401) {
      void onSignOut()
      return
    }
    setError(requestError.message)
  }, [onSignOut])

  useEffect(() => {
    let active = true
    requestJson('/api/owner-data')
      .then((data) => {
        if (active) {
          setItems(data.items)
          setEmployees(data.employees)
          setPayments(data.payments)
        }
      })
      .catch((requestError) => {
        if (active) handleRequestError(requestError)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [handleRequestError])

  function reviewItemAddition(event) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)
    setPendingItem({
      name: String(formData.get('name') ?? '').trim(),
      remarks: String(formData.get('remarks') ?? '').trim(),
      quantity: String(formData.get('quantity') ?? ''),
      quantityUnit: String(formData.get('quantityUnit') ?? ''),
      rate: String(formData.get('rate') ?? ''),
      dateAdded: String(formData.get('dateAdded') ?? ''),
    })
  }

  function cancelItemAddition() {
    if (isSavingItem) return
    setPendingItem(null)
    setError('')
  }

  async function addPendingItem() {
    if (!pendingItem) return
    setError('')
    setIsSavingItem(true)
    try {
      const item = await requestJson('/api/items', {
        method: 'POST',
        body: JSON.stringify({
          name: pendingItem.name,
          remarks: pendingItem.remarks,
          quantity: pendingItem.quantity,
          quantityUnit: pendingItem.quantityUnit,
          rate: pendingItem.rate,
          dateAdded: pendingItem.dateAdded,
        }),
      })
      setItems((currentItems) => [item, ...currentItems])
      addItemFormRef.current?.reset()
      setItemName('')
      setItemQuantityUnit('kg')
      setPendingItem(null)
    } catch (requestError) {
      handleRequestError(requestError)
    } finally {
      setIsSavingItem(false)
    }
  }

  async function addEmployee(event) {
    event.preventDefault()
    setError('')
    const form = event.currentTarget
    const formData = new FormData(form)
    try {
      const employee = await requestJson('/api/employees', {
        method: 'POST',
        body: JSON.stringify({
          name: formData.get('name'),
          role: formData.get('role'),
        }),
      })
      setEmployees((currentEmployees) => [employee, ...currentEmployees])
      form.reset()
    } catch (requestError) {
      handleRequestError(requestError)
    }
  }

  async function addEmployeePayment(event) {
    event.preventDefault()
    setError('')
    const form = event.currentTarget
    const formData = new FormData(form)
    const employeeId = formData.get('employeeId')
    try {
      const payment = await requestJson(`/api/employees/${employeeId}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: formData.get('amount'),
          paidOn: formData.get('paidOn'),
          remarks: formData.get('remarks') ?? '',
        }),
      })
      setPayments((currentPayments) => [payment, ...currentPayments])
      form.reset()
    } catch (requestError) {
      handleRequestError(requestError)
    }
  }

  function requestEmployeeRemoval(employee) {
    setError('')
    setPendingEmployeeRemoval(employee)
  }

  function cancelEmployeeRemoval() {
    if (isRemovingEmployee) return
    setPendingEmployeeRemoval(null)
  }

  async function confirmEmployeeRemoval() {
    if (!pendingEmployeeRemoval) return
    const employeeId = pendingEmployeeRemoval.id
    setError('')
    setIsRemovingEmployee(true)
    try {
      await requestJson(`/api/employees/${employeeId}`, { method: 'DELETE' })
      setEmployees((currentEmployees) => currentEmployees.filter((employee) => employee.id !== employeeId))
      setPayments((currentPayments) => currentPayments.filter((payment) => payment.employeeId !== employeeId))
      if (expandedEmployeeId === employeeId) setExpandedEmployeeId('')
      setPendingEmployeeRemoval(null)
    } catch (requestError) {
      handleRequestError(requestError)
    } finally {
      setIsRemovingEmployee(false)
    }
  }

  function requestItemRemoval(item) {
    setError('')
    setPendingItemRemoval(item)
  }

  function cancelItemRemoval() {
    if (isRemovingItem) return
    setPendingItemRemoval(null)
  }

  async function confirmItemRemoval() {
    if (!pendingItemRemoval) return
    const itemId = pendingItemRemoval.id
    setError('')
    setIsRemovingItem(true)
    try {
      await requestJson(`/api/items?id=${encodeURIComponent(itemId)}`, { method: 'DELETE' })
      setItems((currentItems) => currentItems.filter((item) => item.id !== itemId))
      setPendingItemRemoval(null)
    } catch (requestError) {
      handleRequestError(requestError)
      setPendingItemRemoval(null)
    } finally {
      setIsRemovingItem(false)
    }
  }

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <a className="dashboard-brand" href="/" aria-label="Sri Harsha Ruchiram home">
          <BrandMark />
        </a>
        <div className="dashboard-header-actions">
          <button
            className="home-button"
            onClick={() => { setActiveOption(''); setError('') }}
            type="button"
          >
            Home
          </button>
          <button className="signout-button" onClick={onSignOut} type="button">Sign out</button>
        </div>
      </header>

      <section className="dashboard-content">
        <div className="dashboard-options" aria-label="Owner options">
          <button
            aria-pressed={activeOption === 'add'}
            className={`option-card ${activeOption === 'add' ? 'is-selected' : ''}`}
            onClick={() => { setActiveOption('add'); setError('') }}
            type="button"
          >
            <span className="option-icon" aria-hidden="true">＋</span>
            <span className="option-title">Add items</span>
            <span className="option-description">Add a product to your catalog.</span>
          </button>
          <button
            aria-pressed={activeOption === 'employees'}
            className={`option-card ${activeOption === 'employees' ? 'is-selected' : ''}`}
            onClick={() => { setActiveOption('employees'); setError('') }}
            type="button"
          >
            <span className="option-icon employee-icon" aria-hidden="true">♧</span>
            <span className="option-title">Manage employees</span>
            <span className="option-description">Keep your team list up to date.</span>
          </button>
          <button
            aria-pressed={activeOption === 'items'}
            className={`option-card ${activeOption === 'items' ? 'is-selected' : ''}`}
            onClick={() => { setActiveOption('items'); setError('') }}
            type="button"
          >
            <span className="option-icon list-icon" aria-hidden="true">▤</span>
            <span className="option-title">View your items</span>
            <span className="option-description">{items.length} {items.length === 1 ? 'item' : 'items'} in your catalog.</span>
          </button>
        </div>

        {error && <p className="dashboard-error" role="alert">{error}</p>}
        {!isLoading && !activeOption && <ExpenditureCharts items={items} />}
        {isLoading ? (
          <p className="dashboard-loading" role="status">Loading your workspace…</p>
        ) : (
          <section className="dashboard-workspace" aria-live="polite">
            {activeOption === 'add' && (
              <div className="workspace-panel item-entry-panel">
                <div className="workspace-heading">
                  <p className="eyebrow">PRODUCT CATALOG</p>
                  <h2>Add an item</h2>
                  <p>Enter the details for a food product.</p>
                </div>
                <form className="workspace-form" onSubmit={reviewItemAddition} ref={addItemFormRef}>
                  <div className="item-name-field">
                    <div className="item-name-control">
                      <label htmlFor="new-item-name">Item name</label>
                      <input
                        aria-controls="existing-item-names"
                        aria-expanded={shouldShowItemNameSuggestions}
                        aria-autocomplete="list"
                        autoComplete="off"
                        id="new-item-name"
                        name="name"
                        onChange={(event) => {
                          const nextItemName = event.target.value
                          setItemName(nextItemName)
                          setShowItemNameSuggestions(true)
                          const matchingItem = items.find(
                            (item) => item.name.toLocaleLowerCase() === nextItemName.trim().toLocaleLowerCase(),
                          )
                          setItemQuantityUnit(matchingItem?.quantityUnit ?? 'kg')
                        }}
                        placeholder="e.g. Ragi flour"
                        required
                        value={itemName}
                      />
                      {shouldShowItemNameSuggestions && (
                        <ul className="item-name-suggestions" id="existing-item-names">
                          {matchingItemNames.map((name) => (
                            <li key={name}>
                              <button
                                aria-label={`Use existing item name ${name}`}
                                onClick={() => {
                                  setItemName(name)
                                  const matchingItem = items.find(
                                    (item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
                                  )
                                  setItemQuantityUnit(matchingItem?.quantityUnit ?? 'kg')
                                  setShowItemNameSuggestions(false)
                                }}
                                type="button"
                              >
                                <span>{name}</span>
                                <small>{name === exactItemMatch ? 'Already in catalog' : 'Use existing name'}</small>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <label htmlFor="item-remarks">Remarks</label>
                    <textarea
                      id="item-remarks"
                      maxLength="500"
                      name="remarks"
                      placeholder="Optional notes about this item"
                      rows="3"
                    />
                    {exactItemMatch && (
                      <p aria-live="polite" className="item-name-status">
                        “{exactItemMatch}” already exists. Saving will add another entry with this name, using {existingItem?.quantityUnit === 'pieces' ? 'pieces' : 'kgs'}.
                      </p>
                    )}
                  </div>
                  <div className="quantity-entry-field">
                    <label htmlFor="item-quantity">Quantity</label>
                    <div className="quantity-entry-controls">
                      <input id="item-quantity" min="0.01" name="quantity" placeholder="e.g. 25" required step="0.01" type="number" />
                      <select
                        aria-label="Quantity unit"
                        disabled={Boolean(existingItem)}
                        onChange={(event) => setItemQuantityUnit(event.target.value)}
                        value={itemQuantityUnit}
                      >
                        <option value="kg">kgs</option>
                        <option value="pieces">pieces</option>
                      </select>
                      <input name="quantityUnit" type="hidden" value={itemQuantityUnit} />
                    </div>
                  </div>
                  <label>
                    Total rate
                    <input min="0.01" name="rate" placeholder="e.g. 120" required step="0.01" type="number" />
                  </label>
                  <label>
                    Date added
                    <input defaultValue={getTodayDateInputValue()} name="dateAdded" required type="date" />
                  </label>
                  <button className="submit-button" type="submit">Save item <span aria-hidden="true">→</span></button>
                </form>
              </div>
            )}

            {activeOption === 'employees' && (
              <div className="workspace-panel employee-workspace-panel">
                <div className="workspace-heading">
                  <p className="eyebrow">YOUR TEAM</p>
                  <h2>Manage employees</h2>
                  <p>Add team members or remove them from your list.</p>
                </div>
                <form className="workspace-form employee-form" onSubmit={addEmployee}>
                  <label>
                    Employee name
                    <input autoComplete="off" name="name" placeholder="Enter a name" required />
                  </label>
                  <label>
                    Role
                    <input autoComplete="off" name="role" placeholder="e.g. Production" required />
                  </label>
                  <button className="submit-button" type="submit">Add employee <span aria-hidden="true">→</span></button>
                </form>
                <ul className="record-list">
                  {employees.map((employee) => {
                    const employeePayments = payments
                      .filter((payment) => payment.employeeId === employee.id)
                      .sort((left, right) => right.paidOn.localeCompare(left.paidOn))
                    const isExpanded = expandedEmployeeId === employee.id
                    const paymentHistoryId = `employee-payments-${employee.id}`
                    const totalPaid = employeePayments.reduce((total, payment) => total + payment.amount, 0)
                    return (
                      <li className="employee-record" key={employee.id}>
                        <div className="employee-record-header">
                          <button
                            aria-controls={paymentHistoryId}
                            aria-expanded={isExpanded}
                            className="employee-record-toggle"
                            onClick={() => setExpandedEmployeeId(isExpanded ? '' : employee.id)}
                            type="button"
                          >
                            <span className="record-avatar" aria-hidden="true">{employee.name.charAt(0).toUpperCase()}</span>
                            <span className="record-details">
                              <strong>{employee.name}</strong>
                              <small>{employee.role}</small>
                            </span>
                            <span aria-hidden="true" className="employee-record-chevron">{isExpanded ? '−' : '+'}</span>
                          </button>
                          <button className="remove-button" onClick={() => requestEmployeeRemoval(employee)} type="button">Remove</button>
                        </div>
                        <div className="employee-payment-history" hidden={!isExpanded} id={paymentHistoryId}>
                          {employeePayments.length > 0 ? (
                            <>
                              <p className="employee-total-paid">
                                <span>Total paid</span>
                                <strong>{formatCurrency(totalPaid)}</strong>
                              </p>
                              <div className="employee-payment-entries">
                                {employeePayments.map((payment) => (
                                  <div className="employee-payment-entry" key={payment.id}>
                                    <span className="addition-detail addition-date">
                                      <small>Date paid</small>
                                      <strong>{formatAddedDate(payment.paidOn)}</strong>
                                      {payment.remarks && (
                                        <span className="addition-remarks">{payment.remarks}</span>
                                      )}
                                    </span>
                                    <span className="addition-detail addition-price">
                                      <small>Amount paid</small>
                                      <strong>{formatCurrency(payment.amount)}</strong>
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </>
                          ) : (
                            <p className="employee-no-payments">No payments recorded for this employee yet.</p>
                          )}
                        </div>
                      </li>
                    )
                  })}
                  {employees.length === 0 && <li className="empty-state">No employees added yet.</li>}
                </ul>
                <div className="payment-section">
                  <div className="workspace-heading">
                    <p className="eyebrow">PAYROLL</p>
                    <h2>Record a payment</h2>
                  </div>
                  {employees.length > 0 ? (
                    <form className="workspace-form payment-form" onSubmit={addEmployeePayment}>
                      <label>
                        Employee
                        <select name="employeeId" required>
                          {employees.map((employee) => (
                            <option key={employee.id} value={employee.id}>{employee.name}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Amount (INR)
                        <input min="0.01" name="amount" placeholder="e.g. 10000" required step="0.01" type="number" />
                      </label>
                      <label>
                        Payment date
                        <input defaultValue={getTodayDateInputValue()} name="paidOn" required type="date" />
                      </label>
                      <label htmlFor="payment-remarks">
                        Remarks
                        <textarea
                          id="payment-remarks"
                          maxLength="500"
                          name="remarks"
                          placeholder="Optional notes about this payment"
                          rows="3"
                        />
                      </label>
                      <button className="submit-button" type="submit">Save payment <span aria-hidden="true">→</span></button>
                    </form>
                  ) : (
                    <p className="payment-empty">Add an employee before recording a payment.</p>
                  )}
                  <ul className="record-list payment-list">
                    {payments.map((payment) => {
                      const employee = employees.find((entry) => entry.id === payment.employeeId)
                      return (
                        <li key={payment.id}>
                          <span className="item-record-icon" aria-hidden="true">₹</span>
                          <span className="record-details">
                            <strong>{employee ? employee.name : 'Employee'}</strong>
                            <small>Paid on {formatAddedDate(payment.paidOn)}</small>
                            {payment.remarks && (
                              <span className="addition-remarks">{payment.remarks}</span>
                            )}
                          </span>
                          <span className="quantity-badge">{formatCurrency(payment.amount)}</span>
                        </li>
                      )
                    })}
                    {payments.length === 0 && <li className="empty-state">No payments recorded yet.</li>}
                  </ul>
                </div>
              </div>
            )}

            {activeOption === 'items' && (
              <div className="workspace-panel item-catalog-panel">
                <div className="workspace-heading">
                  <p className="eyebrow">PRODUCT CATALOG</p>
                  <h2>Your items</h2>
                  <p>Items you have added to the catalog.</p>
                </div>
                <div className="item-filters">
                  <label className="item-filter-control" htmlFor="item-search">
                    Search items
                    <input
                      id="item-search"
                      onChange={(event) => setItemSearch(event.target.value)}
                      placeholder="Search by item name"
                      type="search"
                      value={itemSearch}
                    />
                  </label>
                  <div className="item-filter-control">
                    <label htmlFor="item-name-filter">Filter by item</label>
                    <select
                      id="item-name-filter"
                      onChange={(event) => setSelectedItem(event.target.value)}
                      value={selectedItem}
                    >
                      <option value="">All items</option>
                      {itemNames.map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </div>
                  <div aria-label="Filter by date" className="item-filter-control item-date-range-control" role="group">
                    <div className="item-date-filter">
                      <label className="item-date-input" htmlFor="item-date-start">
                        Start date
                        <input
                          id="item-date-start"
                          onChange={(event) => setDateFilterStart(event.target.value)}
                          type="date"
                          value={dateFilterStart}
                        />
                      </label>
                      <label className="item-date-input" htmlFor="item-date-end">
                        End date
                        <input
                          id="item-date-end"
                          onChange={(event) => setDateFilterEnd(event.target.value)}
                          type="date"
                          value={dateFilterEnd}
                        />
                      </label>
                      <button
                        aria-label="Reset date filters"
                        className="item-date-reset"
                        onClick={() => {
                          setDateFilterStart('')
                          setDateFilterEnd('')
                        }}
                        type="button"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                </div>
                {isDateRangeInvalid && (
                  <p className="dashboard-error" role="alert">The end date must be on or after the start date.</p>
                )}
                <p aria-live="polite" className="item-result-count">
                  Showing {groupedItems.length} of {itemNames.length} {itemNames.length === 1 ? 'product' : 'products'}
                  {' '}({filteredItems.length} {filteredItems.length === 1 ? 'addition' : 'additions'})
                </p>
                <div className="item-list-summary">
                  <p className="item-total-amount">
                    <span>Total amount</span>
                    <strong>{formatCurrency(filteredItemsTotal)}</strong>
                  </p>
                  <button
                    className="submit-button report-download-button"
                    disabled={filteredItems.length === 0 || isDateRangeInvalid || isDownloadingItemsPdf}
                    onClick={downloadItemsPdf}
                    type="button"
                  >
                    {isDownloadingItemsPdf ? 'Preparing PDF…' : 'Download PDF'}
                    {!isDownloadingItemsPdf && <span aria-hidden="true">↓</span>}
                  </button>
                </div>
                <ul className="record-list item-list">
                  {groupedItems.map((group) => {
                    const isExpanded = expandedItemName === group.key
                    const detailsId = `item-additions-${encodeURIComponent(group.key)}`
                    return (
                      <li className="item-group" key={group.key}>
                        <button
                          aria-controls={detailsId}
                          aria-expanded={isExpanded}
                          className="item-group-toggle"
                          onClick={() => setExpandedItemName(isExpanded ? '' : group.key)}
                          type="button"
                        >
                          <span className="item-record-icon" aria-hidden="true">◈</span>
                          <span className="record-details">
                            <strong>{group.name}</strong>
                            <span className="item-group-totals">
                              <span className="item-group-total item-group-price">
                                <small>Total price</small>
                                <strong>{formatCurrency(group.rate)}</strong>
                              </span>
                              <span className="item-group-total item-group-quantity">
                                <small>Total quantity</small>
                                <strong>{group.quantity} {group.quantityUnit}</strong>
                              </span>
                            </span>
                          </span>
                          <span aria-hidden="true" className="item-group-chevron">{isExpanded ? '−' : '+'}</span>
                        </button>
                        <ul className="item-additions" hidden={!isExpanded} id={detailsId}>
                          {group.additions.map((addition) => (
                            <li key={addition.id}>
                              <span className="addition-detail addition-date">
                                <small>Date added</small>
                                <strong>{formatAddedDate(addition.dateAdded ?? addition.createdAt)}</strong>
                                {addition.remarks && (
                                  <span className="addition-remarks">{addition.remarks}</span>
                                )}
                              </span>
                              <span className="addition-detail addition-price">
                                <small>Price</small>
                                <strong>{formatCurrency(addition.rate)}</strong>
                                <small className="addition-price-per-unit">
                                  {formatCurrency(addition.rate / addition.quantity)} / {addition.quantityUnit}
                                </small>
                              </span>
                              <span className="addition-detail addition-quantity">
                                <small>Quantity</small>
                                <strong>{addition.quantity} {addition.quantityUnit}</strong>
                              </span>
                              <button
                                aria-label={`Delete ${group.name} entry from ${formatAddedDate(addition.dateAdded ?? addition.createdAt)}`}
                                className="item-removal-button"
                                onClick={() => requestItemRemoval(addition)}
                                type="button"
                              >
                                Delete
                              </button>
                            </li>
                          ))}
                        </ul>
                      </li>
                    )
                  })}
                  {items.length === 0 && <li className="empty-state">No items yet. Choose “Add items” to create your first product.</li>}
                  {items.length > 0 && filteredItems.length === 0 && (
                    <li className="empty-state">No items match your search and filters.</li>
                  )}
                </ul>
              </div>
            )}
          </section>
        )}
      </section>
      <dialog
        aria-describedby="item-removal-description"
        aria-labelledby="item-removal-title"
        className="item-confirmation-dialog item-removal-dialog"
        onCancel={(event) => {
          event.preventDefault()
          cancelItemRemoval()
        }}
        ref={itemRemovalDialogRef}
      >
        {pendingItemRemoval && (
          <div className="item-confirmation-content">
            <p className="eyebrow">PRODUCT CATALOG</p>
            <h2 id="item-removal-title">Delete this item entry?</h2>
            <p className="item-confirmation-description" id="item-removal-description">
              This will permanently delete this item entry. This action cannot be undone.
            </p>
            <div className="item-removal-summary">
              <span>Item</span>
              <strong>{pendingItemRemoval.name}</strong>
              <small>
                {formatAddedDate(pendingItemRemoval.dateAdded ?? pendingItemRemoval.createdAt)}
                {' · '}{pendingItemRemoval.quantity} {pendingItemRemoval.quantityUnit}
                {' · '}{formatCurrency(pendingItemRemoval.rate)}
              </small>
            </div>
            <div className="item-confirmation-actions">
              <button
                autoFocus
                className="confirmation-cancel-button"
                disabled={isRemovingItem}
                onClick={cancelItemRemoval}
                type="button"
              >
                Keep item
              </button>
              <button
                className="item-removal-confirm-button"
                disabled={isRemovingItem}
                onClick={confirmItemRemoval}
                type="button"
              >
                {isRemovingItem ? 'Deleting…' : 'Delete item'}
              </button>
            </div>
          </div>
        )}
      </dialog>
      <dialog
        aria-describedby="employee-removal-description"
        aria-labelledby="employee-removal-title"
        className="item-confirmation-dialog employee-removal-dialog"
        onCancel={(event) => {
          event.preventDefault()
          cancelEmployeeRemoval()
        }}
        ref={employeeRemovalDialogRef}
      >
        {pendingEmployeeRemoval && (
          <div className="item-confirmation-content">
            <p className="eyebrow">TEAM MANAGEMENT</p>
            <h2 id="employee-removal-title">Delete this employee?</h2>
            <p className="item-confirmation-description" id="employee-removal-description">
              This will permanently delete the employee and all recorded payment history. This action cannot be undone.
            </p>
            <div className="employee-removal-summary">
              <span>Employee</span>
              <strong>{pendingEmployeeRemoval.name}</strong>
              <small>{pendingEmployeeRemoval.role}</small>
            </div>
            <div className="item-confirmation-actions">
              <button
                autoFocus
                className="confirmation-cancel-button"
                disabled={isRemovingEmployee}
                onClick={cancelEmployeeRemoval}
                type="button"
              >
                Keep employee
              </button>
              <button
                className="employee-removal-confirm-button"
                disabled={isRemovingEmployee}
                onClick={confirmEmployeeRemoval}
                type="button"
              >
                {isRemovingEmployee ? 'Deleting…' : 'Delete employee'}
              </button>
            </div>
          </div>
        )}
      </dialog>
      <dialog
        aria-describedby="item-confirmation-description"
        aria-labelledby="item-confirmation-title"
        className="item-confirmation-dialog"
        onCancel={(event) => {
          event.preventDefault()
          cancelItemAddition()
        }}
        ref={itemConfirmationDialogRef}
      >
        {pendingItem && (
          <div className="item-confirmation-content">
            <p className="eyebrow">PRODUCT CATALOG</p>
            <h2 id="item-confirmation-title">Confirm item addition</h2>
            <p className="item-confirmation-description" id="item-confirmation-description">
              Please review these details before adding the item.
            </p>
            <div className="item-confirmation-name">
              <span>Item name</span>
              <strong>{pendingItem.name}</strong>
            </div>
            {pendingItem.remarks && (
              <p className="item-confirmation-remarks">
                <span>Remarks: </span>{pendingItem.remarks}
              </p>
            )}
            <div className="item-confirmation-values">
              <div className="item-confirmation-value confirmation-price">
                <span>Price</span>
                <strong>{formatCurrency(Number(pendingItem.rate))}</strong>
              </div>
              <div className="item-confirmation-value confirmation-quantity">
                <span>Quantity</span>
                <strong>{pendingItem.quantity} {pendingItem.quantityUnit}</strong>
              </div>
            </div>
            <div className="item-confirmation-actions">
              <button
                autoFocus
                className="confirmation-cancel-button"
                disabled={isSavingItem}
                onClick={cancelItemAddition}
                type="button"
              >
                Cancel
              </button>
              <button
                className="submit-button confirmation-add-button"
                disabled={isSavingItem}
                onClick={addPendingItem}
                type="button"
              >
                {isSavingItem ? 'Adding item…' : 'Add item'}
                {!isSavingItem && <span aria-hidden="true">→</span>}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </main>
  )
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isCheckingSession, setIsCheckingSession] = useState(true)

  useEffect(() => {
    let active = true
    requestJson('/api/auth/session')
      .then((session) => {
        if (active && session.authenticated) {
          setIsAuthenticated(true)
        }
      })
      .catch(() => {
        if (active) setIsAuthenticated(false)
      })
      .finally(() => {
        if (active) setIsCheckingSession(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function signIn(credentials) {
    await requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    })
    setIsAuthenticated(true)
  }

  async function signOut() {
    try {
      await requestJson('/api/auth/logout', { method: 'POST' })
    } finally {
      setIsAuthenticated(false)
    }
  }

  return (
    <div className="app-shell">
      {isCheckingSession ? (
        <main className="session-loading" role="status">Checking your secure session…</main>
      ) : isAuthenticated ? (
        <OwnerDashboard onSignOut={signOut} />
      ) : (
        <LoginPage onLogin={signIn} />
      )}
      <footer className="site-footer">
        &copy; {COPYRIGHT_YEAR} Sri Harsha Ruchiram. All rights reserved.
      </footer>
    </div>
  )
}

export default App

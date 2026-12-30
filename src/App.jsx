import { useCallback, useEffect, useRef, useState } from 'react'
import shLogo from '../Logo/SH Logo.png'
import shTitle from '../Logo/SH Title.png'
import {
  amountInIndianWords,
  calculateFoodItemBill,
  formatFoodInvoiceNumber,
  groupFoodItemsForBill,
} from './foodItemBill.js'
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

function formatDateInputValue(dateValue) {
  const date = String(dateValue ?? '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return ''
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
}

function parseDateInputValue(dateValue) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(dateValue ?? '').trim())
  if (!match) return ''

  const [, dayText, monthText, yearText] = match
  const day = Number(dayText)
  const month = Number(monthText)
  const year = Number(yearText)
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return ''
  }

  return `${yearText}-${monthText}-${dayText}`
}

function isValidIsoDate(dateValue) {
  return parseDateInputValue(formatDateInputValue(dateValue)) === dateValue
}

function DateInput({ id, name, value, defaultValue, onChange, required = false }) {
  const [uncontrolledValue, setUncontrolledValue] = useState(
    value === undefined ? formatDateInputValue(defaultValue) : value,
  )
  const displayValue = value === undefined ? uncontrolledValue : value
  const datePickerRef = useRef(null)
  const dateTextInputRef = useRef(null)

  useEffect(() => {
    if (value !== undefined) return undefined

    const form = dateTextInputRef.current?.form
    if (!form) return undefined

    function resetDateInput() {
      setUncontrolledValue(formatDateInputValue(defaultValue))
    }

    form.addEventListener('reset', resetDateInput)
    return () => form.removeEventListener('reset', resetDateInput)
  }, [defaultValue, value])

  function updateDisplayValue(nextValue) {
    if (value === undefined) setUncontrolledValue(nextValue)
    onChange?.(nextValue)
  }

  return (
    <span className="date-input-control">
      <input
        className="date-input-text"
        id={id}
        inputMode="numeric"
        maxLength="10"
        name={name}
        onChange={(event) => updateDisplayValue(event.target.value)}
        pattern="[0-9]{2}/[0-9]{2}/[0-9]{4}"
        placeholder="dd/mm/yyyy"
        ref={dateTextInputRef}
        required={required}
        type="text"
        value={displayValue}
      />
      <button
        aria-label="Open date picker"
        className="date-picker-button"
        onClick={() => {
          const datePicker = datePickerRef.current
          if (typeof datePicker?.showPicker === 'function') {
            datePicker.showPicker()
          } else {
            datePicker?.click()
          }
        }}
        type="button"
      >
        <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
          <rect height="16" rx="2" stroke="currentColor" strokeWidth="1.7" width="18" x="3" y="5" />
          <path d="M7 3v4m10-4v4M3 9h18m-14 4h3m-3 4h3m4-4h3" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
        </svg>
      </button>
      <input
        aria-hidden="true"
        className="date-picker-native"
        onChange={(event) => updateDisplayValue(formatDateInputValue(event.target.value))}
        ref={datePickerRef}
        tabIndex="-1"
        type="date"
        value={parseDateInputValue(displayValue)}
      />
    </span>
  )
}

function formatAddedDate(dateValue) {
  return formatDateInputValue(dateValue)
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
const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MENU_MEALS = ['Tiffin', 'Lunch', 'Dinner']

function createWeeklyMenuState(entries) {
  const menu = Object.fromEntries(
    MENU_MEALS.flatMap((meal) => WEEK_DAYS.map((day) => [`${meal}:${day}`, ''])),
  )

  entries.forEach(({ day, meal, item }) => {
    menu[`${meal}:${day}`] = item
  })

  return menu
}

function ExpenditureCharts({ items, todayDate }) {
  const [itemLimit, setItemLimit] = useState('10')
  const [monthFilter, setMonthFilter] = useState('all')
  const today = todayDate
  const currentYear = Number(today.slice(0, 4))
  const currentMonth = Number(today.slice(5, 7)) - 1
  const latestDatedItem = items.reduce((latest, item) => {
    const date = String(item.dateAdded ?? item.createdAt ?? '').slice(0, 10)
    if (!/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date) || date > today) return latest
    return !latest || date > latest.date ? { item, date } : latest
  }, null)
  const selectedMonthIndex = currentYear * 12 + currentMonth - Number(monthFilter)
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

async function downloadPdfReport({ title, fileName, headers, rows, totalLabel, logo, invoice, todayDate }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  const document = new jsPDF()
  let tableStartY = 34
  if (invoice) {
    const logoImage = new Image()
    logoImage.src = logo
    await logoImage.decode()
    document.addImage(logoImage, 'PNG', 14, 9, 24, 14)
    document.setFontSize(17)
    document.setTextColor(41, 58, 47)
    document.text('Sri Harsha Ruchiram', 43, 16)
    document.setFontSize(10)
    document.setTextColor(100, 114, 97)
    document.text('Food items', 43, 23)
    document.setFontSize(18)
    document.setTextColor(41, 58, 47)
    document.text('INVOICE', 196, 15, { align: 'right' })
    document.setFontSize(9)
    document.setTextColor(70, 78, 70)
    document.text(`Invoice no: ${invoice.number}`, 196, 22, { align: 'right' })
    document.text(`Issue date: ${invoice.date}`, 196, 28, { align: 'right' })
    document.setDrawColor(208, 216, 205)
    document.line(14, 35, 196, 35)
    document.setFontSize(9)
    document.setTextColor(100, 114, 97)
    document.text('BILLING PERIOD', 14, 44)
    document.setFontSize(10)
    document.setTextColor(41, 58, 47)
    document.text(invoice.period, 14, 50)
    tableStartY = 58
  } else if (logo) {
    const logoImage = new Image()
    logoImage.src = logo
    await logoImage.decode()
    document.addImage(logoImage, 'PNG', 14, 9, 24, 14)
    document.setFontSize(18)
    document.setTextColor(41, 58, 47)
    document.text('Sri Harsha Ruchiram', 43, 16)
    document.setFontSize(11)
    document.setTextColor(100, 114, 97)
    document.text(title, 43, 24)
    document.setFontSize(10)
    document.text(`Date: ${formatAddedDate(todayDate)}`, 196, 16, { align: 'right' })
    tableStartY = 36
  } else {
    document.setFontSize(18)
    document.setTextColor(41, 58, 47)
    document.text('Sri Harsha Ruchiram', 14, 20)
    document.setFontSize(11)
    document.setTextColor(100, 114, 97)
    document.text(title, 14, 28)
  }
  autoTable(document, {
    startY: tableStartY,
    head: [headers],
    body: rows,
    headStyles: { fillColor: [40, 82, 58] },
    alternateRowStyles: { fillColor: [247, 245, 236] },
    styles: { fontSize: 10, cellPadding: 3 },
    margin: { left: 14, right: 14 },
  })
  if (invoice && totalLabel) {
    let totalY = document.lastAutoTable.finalY + 10
    if (totalY > document.internal.pageSize.getHeight() - 20) {
      document.addPage()
      totalY = 20
    }
    document.setFont('helvetica', 'bold')
    document.setFontSize(11)
    const totalBoxWidth = Math.max(80, document.getTextWidth(totalLabel) + 60)
    document.setFillColor(239, 244, 236)
    document.setDrawColor(208, 216, 205)
    document.roundedRect(196 - totalBoxWidth, totalY - 7, totalBoxWidth, 16, 2, 2, 'FD')
    document.setTextColor(41, 58, 47)
    document.text('TOTAL AMOUNT', 201 - totalBoxWidth, totalY + 3)
    document.text(totalLabel, 191, totalY + 3, { align: 'right' })
  } else if (totalLabel) {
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

async function downloadFoodInvoicePdf({ fileName, billNumber, date, items, totals, amountWords }) {
  const { jsPDF } = await import('jspdf')
  const document = new jsPDF()
  const pageWidth = document.internal.pageSize.getWidth()
  const pageHeight = document.internal.pageSize.getHeight()
  const left = 9
  const right = pageWidth - left
  const blue = [27, 57, 128]
  const columns = [left, 32, 102, 134, 164, right]
  const tableTop = 45
  const headerHeight = 9
  const rowHeight = 8.5
  const rowsPerPage = 13
  const currency = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const pageCount = Math.max(1, Math.ceil(items.length / rowsPerPage))

  function setBlueText(size) {
    document.setTextColor(...blue)
    document.setFont('times', 'bold')
    document.setFontSize(size)
  }

  function drawPageHeader(pageIndex) {
    document.setDrawColor(...blue)
    document.setLineWidth(0.7)
    document.rect(left, 4, right - left, pageHeight - 8)

    setBlueText(10)
    document.text('GSTIN: 36HDQPS9489R1ZN', left + 3, 11)
    document.text('Cell: 9848432638', right - 3, 11, { align: 'right' })
    setBlueText(20)
    document.text('SRI HARSHA RUCHIRAM', pageWidth / 2, 25, { align: 'center' })
    setBlueText(11)
    document.text(
      'Survey No.300 Malkapur (V) Choutuppal (M) Yadadri Bhuvanagiri (Dt) Telangana 508252.',
      pageWidth / 2,
      32,
      { align: 'center' },
    )
    setBlueText(10)
    document.text(`Bill No.: ${billNumber}`, left + 3, 40)
    document.text(`Date: ${date}`, right - 3, 40, { align: 'right' })
    if (pageIndex > 0) {
      setBlueText(8)
      document.text('Continued', pageWidth / 2, 40, { align: 'center' })
    }
  }

  function drawTableHeader() {
    document.setDrawColor(...blue)
    document.setLineWidth(0.55)
    document.rect(left, tableTop, right - left, headerHeight)
    for (const x of columns.slice(1, -1)) {
      document.line(x, tableTop, x, tableTop + headerHeight)
    }
    setBlueText(11)
    document.text('S.No.', (columns[0] + columns[1]) / 2, tableTop + 6, { align: 'center' })
    document.text('Item', (columns[1] + columns[2]) / 2, tableTop + 6, { align: 'center' })
    document.text('Quantity', (columns[2] + columns[3]) / 2, tableTop + 6, { align: 'center' })
    document.text('Rate', (columns[3] + columns[4]) / 2, tableTop + 6, { align: 'center' })
    document.text('Amount', (columns[4] + columns[5]) / 2, tableTop + 6, { align: 'center' })
  }

  function drawItemRows(pageItems, firstItemIndex) {
    const rowStart = tableTop + headerHeight
    document.setDrawColor(...blue)
    document.setLineWidth(0.45)

    for (let rowIndex = 0; rowIndex < rowsPerPage; rowIndex += 1) {
      const y = rowStart + rowIndex * rowHeight
      document.rect(left, y, right - left, rowHeight)
      for (const x of columns.slice(1, -1)) {
        document.line(x, y, x, y + rowHeight)
      }

      const item = pageItems[rowIndex]
      if (!item) continue
      const baseline = y + 5.6
      setBlueText(11)
      document.text(String(firstItemIndex + rowIndex + 1), (columns[0] + columns[1]) / 2, baseline, { align: 'center' })
      const nameLines = document.splitTextToSize(item.name, columns[2] - columns[1] - 5)
      document.text(nameLines.slice(0, 2), columns[1] + 2.5, y + (nameLines.length > 1 ? 3.1 : 5.6))
      document.text(String(item.quantity), (columns[2] + columns[3]) / 2, baseline, { align: 'center' })
      document.text(currency.format(item.rate), columns[4] - 2, baseline, { align: 'right' })
      document.text(currency.format(item.totalRate), columns[5] - 2, baseline, { align: 'right' })
    }
  }

  function drawTotalsAndFooter() {
    const tableBottom = tableTop + headerHeight + rowsPerPage * rowHeight
    const totalRows = [
      ['Total', totals.subtotal],
      ['SGST 2.5%', totals.sgst],
      ['CGST 2.5%', totals.cgst],
      ['Grand Total', totals.grandTotal],
    ]
    const summaryRowHeight = 8.5
    document.setDrawColor(...blue)
    document.setLineWidth(0.5)

    totalRows.forEach(([label, amount], index) => {
      const y = tableBottom + index * summaryRowHeight
      document.rect(left, y, columns[4] - left, summaryRowHeight)
      document.rect(columns[4], y, right - columns[4], summaryRowHeight)
      setBlueText(index === totalRows.length - 1 ? 14 : 12)
      document.text(label, (left + columns[4]) / 2, y + 5.8, { align: 'center' })
      document.text(currency.format(amount), right - 2, y + 5.8, { align: 'right' })
    })

    const wordsTop = tableBottom + totalRows.length * summaryRowHeight + 8
    setBlueText(14)
    document.text('Amount in Words:', left + 2, wordsTop)
    setBlueText(12)
    const wordsLines = document.splitTextToSize(amountWords, right - left - 6)
    const visibleWordsLines = wordsLines.slice(0, 2)
    document.text(visibleWordsLines, left + 2, wordsTop + 9)
    const wordsUnderlineY = wordsTop + 11 + (visibleWordsLines.length - 1) * 5
    document.setDrawColor(...blue)
    document.setLineWidth(0.3)
    document.line(left + 2, wordsUnderlineY, right - 2, wordsUnderlineY)

    setBlueText(14)
    const bankTop = wordsTop + 24
    const bankDetails = [
      ['Account Name', 'Sri Harsha Ruchiram'],
      ['Account Number', '242611010000174'],
      ['Bank Name', 'Union Bank Of India'],
      ['Branch', 'Abdullapurmet'],
      ['IFSC Code', 'UBIN0824267'],
    ]
    bankDetails.forEach(([label, value], index) => {
      const y = bankTop + index * 6
      document.text(label, left + 3, y)
      document.text(':', left + 49, y)
      document.text(value, left + 53, y)
    })
    setBlueText(14)
    const proprietorY = pageHeight - 14
    document.text('For Sri Harsha Ruchiram', right - 2, proprietorY - 12, { align: 'right' })
    document.text('Proprietor', right - 2, proprietorY, { align: 'right' })
  }

  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    if (pageIndex > 0) document.addPage()
    drawPageHeader(pageIndex)
    drawTableHeader()
    const start = pageIndex * rowsPerPage
    drawItemRows(items.slice(start, start + rowsPerPage), start)
    if (pageIndex === pageCount - 1) {
      drawTotalsAndFooter()
    } else {
      setBlueText(9)
      document.text('Continued on next page', right - 3, pageHeight - 12, { align: 'right' })
    }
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

function OwnerDashboard({
  isDarkMode,
  onSignOut,
  onThemeToggle,
  onTodaySync,
  initialTodayDate,
  initialDateError,
}) {
  const [activeOption, setActiveOption] = useState('')
  const [items, setItems] = useState([])
  const [foodItems, setFoodItems] = useState([])
  const [weeklyMenu, setWeeklyMenu] = useState(() => createWeeklyMenuState([]))
  const [menuDraft, setMenuDraft] = useState(null)
  const [employees, setEmployees] = useState([])
  const [payments, setPayments] = useState([])
  const [todayDate, setTodayDate] = useState(initialTodayDate)
  const [itemName, setItemName] = useState('')
  const [itemQuantityUnit, setItemQuantityUnit] = useState('kg')
  const [foodItemName, setFoodItemName] = useState('')
  const [foodItemRate, setFoodItemRate] = useState('')
  const [showItemNameSuggestions, setShowItemNameSuggestions] = useState(false)
  const [showFoodItemNameSuggestions, setShowFoodItemNameSuggestions] = useState(false)
  const [itemSearch, setItemSearch] = useState('')
  const [foodItemSearch, setFoodItemSearch] = useState('')
  const [expandedItemName, setExpandedItemName] = useState('')
  const [expandedFoodItemName, setExpandedFoodItemName] = useState('')
  const [expandedEmployeeId, setExpandedEmployeeId] = useState('')
  const [selectedItem, setSelectedItem] = useState('')
  const [selectedFoodItem, setSelectedFoodItem] = useState('')
  const [dateFilterStart, setDateFilterStart] = useState('')
  const [dateFilterEnd, setDateFilterEnd] = useState('')
  const [foodDateFilterStart, setFoodDateFilterStart] = useState('')
  const [foodDateFilterEnd, setFoodDateFilterEnd] = useState('')
  const [isDownloadingItemsPdf, setIsDownloadingItemsPdf] = useState(false)
  const [isDownloadingFoodItemsBill, setIsDownloadingFoodItemsBill] = useState(false)
  const [pendingItem, setPendingItem] = useState(null)
  const [isSavingItem, setIsSavingItem] = useState(false)
  const [pendingItemRemoval, setPendingItemRemoval] = useState(null)
  const [isRemovingItem, setIsRemovingItem] = useState(false)
  const [pendingFoodItemRemoval, setPendingFoodItemRemoval] = useState(null)
  const [isRemovingFoodItem, setIsRemovingFoodItem] = useState(false)
  const [isSavingMenu, setIsSavingMenu] = useState(false)
  const [pendingEmployeeRemoval, setPendingEmployeeRemoval] = useState(null)
  const [isRemovingEmployee, setIsRemovingEmployee] = useState(false)
  const [isEditingMenu, setIsEditingMenu] = useState(false)
  const [error, setError] = useState(initialDateError)
  const [isLoading, setIsLoading] = useState(true)
  const addItemFormRef = useRef(null)
  const itemConfirmationDialogRef = useRef(null)
  const itemRemovalDialogRef = useRef(null)
  const foodItemRemovalDialogRef = useRef(null)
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
  const foodItemNames = [...new Map(foodItems.map((item) => [item.name.toLocaleLowerCase(), item.name])).values()]
    .sort((left, right) => left.localeCompare(right))
  const normalizedFoodItemName = foodItemName.trim().toLocaleLowerCase()
  const matchingFoodItemNames = normalizedFoodItemName
    ? foodItemNames.filter((name) => name.toLocaleLowerCase().startsWith(normalizedFoodItemName)).slice(0, 6)
    : []
  const shouldShowFoodItemNameSuggestions = showFoodItemNameSuggestions && matchingFoodItemNames.length > 0
  const exactFoodItemMatch = foodItemNames.find((name) => name.toLocaleLowerCase() === normalizedFoodItemName)
  const normalizedItemSearch = itemSearch.trim().toLocaleLowerCase()
  const dateFilterStartIso = parseDateInputValue(dateFilterStart)
  const dateFilterEndIso = parseDateInputValue(dateFilterEnd)
  const isDateRangeInvalid = Boolean(
    (dateFilterStart && !dateFilterStartIso) ||
    (dateFilterEnd && !dateFilterEndIso) ||
    (dateFilterStartIso && dateFilterEndIso && dateFilterStartIso > dateFilterEndIso),
  )
  const filteredItems = items.filter((item) => {
    const itemDate = String(item.dateAdded ?? item.createdAt ?? '').slice(0, 10)
    const matchesSearch = item.name.toLocaleLowerCase().includes(normalizedItemSearch)
    const matchesSelectedItem = !selectedItem
      || item.name.toLocaleLowerCase() === selectedItem.toLocaleLowerCase()
    const matchesDate = !isDateRangeInvalid
      && (!dateFilterStartIso || itemDate >= dateFilterStartIso)
      && (!dateFilterEndIso || itemDate <= dateFilterEndIso)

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
  const normalizedFoodItemSearch = foodItemSearch.trim().toLocaleLowerCase()
  const foodDateFilterStartIso = parseDateInputValue(foodDateFilterStart)
  const foodDateFilterEndIso = parseDateInputValue(foodDateFilterEnd)
  const isFoodDateRangeInvalid = Boolean(
    (foodDateFilterStart && !foodDateFilterStartIso) ||
    (foodDateFilterEnd && !foodDateFilterEndIso) ||
    (foodDateFilterStartIso && foodDateFilterEndIso && foodDateFilterStartIso > foodDateFilterEndIso),
  )
  const filteredFoodItems = foodItems.filter((item) => {
    const itemDate = String(item.dateAdded ?? item.createdAt ?? '').slice(0, 10)
    const matchesSearch = item.name.toLocaleLowerCase().includes(normalizedFoodItemSearch)
    const matchesSelectedFoodItem = !selectedFoodItem
      || item.name.toLocaleLowerCase() === selectedFoodItem.toLocaleLowerCase()
    const matchesDate = !isFoodDateRangeInvalid
      && (!foodDateFilterStartIso || itemDate >= foodDateFilterStartIso)
      && (!foodDateFilterEndIso || itemDate <= foodDateFilterEndIso)

    return matchesSearch && matchesSelectedFoodItem && matchesDate
  })
  const filteredFoodItemsTotal = filteredFoodItems.reduce(
    (total, item) => total + item.rate * item.quantity,
    0,
  )
  const groupedFoodItems = [...filteredFoodItems.reduce((groups, item) => {
    const key = item.name.toLocaleLowerCase()
    const existingGroup = groups.get(key)
    if (existingGroup) {
      existingGroup.quantity += item.quantity
      existingGroup.rate += item.rate * item.quantity
      existingGroup.additions.push(item)
    } else {
      groups.set(key, {
        key,
        name: item.name,
        quantity: item.quantity,
        rate: item.rate * item.quantity,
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
    const dialog = foodItemRemovalDialogRef.current
    if (!dialog) return
    if (pendingFoodItemRemoval && !dialog.open) dialog.showModal()
    if (!pendingFoodItemRemoval && dialog.open) dialog.close()
  }, [pendingFoodItemRemoval])

  useEffect(() => {
    const dialog = employeeRemovalDialogRef.current
    if (!dialog) return
    if (pendingEmployeeRemoval && !dialog.open) dialog.showModal()
    if (!pendingEmployeeRemoval && dialog.open) dialog.close()
  }, [pendingEmployeeRemoval])

  async function downloadItemsPdf() {
    if (!isValidIsoDate(todayDate)) {
      setError('Could not sync today’s date from the server.')
      return
    }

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
        todayDate,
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

  async function downloadFoodItemsBill() {
    if (!isValidIsoDate(todayDate)) {
      setError('Could not sync today’s date from the server.')
      return
    }

    setError('')
    setIsDownloadingFoodItemsBill(true)
    try {
      const sortedFoodItems = [...filteredFoodItems].sort((left, right) => {
        const leftDate = String(left.dateAdded ?? left.createdAt ?? '').slice(0, 10)
        const rightDate = String(right.dateAdded ?? right.createdAt ?? '').slice(0, 10)
        return rightDate.localeCompare(leftDate)
      })
      const billItems = groupFoodItemsForBill(sortedFoodItems)
      const totals = calculateFoodItemBill(sortedFoodItems)
      const invoiceNumber = formatFoodInvoiceNumber(todayDate)
      await downloadFoodInvoicePdf({
        fileName: `sri-harsha-ruchiram-invoice-${invoiceNumber}.pdf`,
        billNumber: invoiceNumber,
        date: formatAddedDate(todayDate),
        items: billItems,
        totals,
        amountWords: amountInIndianWords(totals.grandTotal),
      })
    } catch (downloadError) {
      const message = downloadError instanceof Error ? downloadError.message : 'An unexpected error occurred.'
      setError(`Could not download the food items bill: ${message}`)
    } finally {
      setIsDownloadingFoodItemsBill(false)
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
          if (!isValidIsoDate(data.today)) {
            throw new Error('Could not sync today’s date from the server.')
          }
          setTodayDate(data.today)
          onTodaySync(data.today)
          setItems(data.items)
          setFoodItems(data.foodItems)
          setWeeklyMenu(createWeeklyMenuState(data.weeklyMenu))
          setEmployees(data.employees)
          setPayments(data.payments)
          setError('')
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
  }, [handleRequestError, onTodaySync])

  function startMenuEditing() {
    setMenuDraft({ ...weeklyMenu })
    setIsEditingMenu(true)
    setError('')
  }

  function cancelMenuEditing() {
    setMenuDraft(null)
    setIsEditingMenu(false)
    setError('')
  }

  async function saveWeeklyMenu() {
    setError('')
    setIsSavingMenu(true)

    try {
      const entries = MENU_MEALS.flatMap((meal) => WEEK_DAYS.map((day) => ({
        meal,
        day,
        item: menuDraft[`${meal}:${day}`].trim(),
      })))
      const savedMenu = await requestJson('/api/menu', {
        method: 'PUT',
        body: JSON.stringify({ entries }),
      })
      setWeeklyMenu(createWeeklyMenuState(savedMenu.entries))
      setMenuDraft(null)
      setIsEditingMenu(false)
    } catch (requestError) {
      handleRequestError(requestError)
    } finally {
      setIsSavingMenu(false)
    }
  }

  function updateMenuCell(meal, day, value) {
    setMenuDraft((currentMenu) => ({
      ...currentMenu,
      [`${meal}:${day}`]: value,
    }))
  }

  function reviewItemAddition(event) {
    event.preventDefault()
    setError('')
    const formData = new FormData(event.currentTarget)
    const dateAdded = parseDateInputValue(String(formData.get('dateAdded') ?? ''))
    if (!dateAdded) {
      setError('Enter a valid date in DD/MM/YYYY format.')
      return
    }

    setPendingItem({
      name: String(formData.get('name') ?? '').trim(),
      remarks: String(formData.get('remarks') ?? '').trim(),
      quantity: String(formData.get('quantity') ?? ''),
      quantityUnit: String(formData.get('quantityUnit') ?? ''),
      rate: String(formData.get('rate') ?? ''),
      dateAdded,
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

  async function addFoodItem(event) {
    event.preventDefault()
    setError('')
    const form = event.currentTarget
    const formData = new FormData(form)
    const dateAdded = parseDateInputValue(String(formData.get('dateAdded') ?? ''))
    if (!dateAdded) {
      setError('Enter a valid date in DD/MM/YYYY format.')
      return
    }

    try {
      const foodItem = await requestJson('/api/food-items', {
        method: 'POST',
        body: JSON.stringify({
          name: foodItemName,
          quantity: formData.get('quantity'),
          remarks: formData.get('remarks'),
          rate: foodItemRate,
          dateAdded,
        }),
      })
      setFoodItems((currentFoodItems) => [foodItem, ...currentFoodItems])
      form.reset()
      setFoodItemName('')
      setFoodItemRate('')
      setShowFoodItemNameSuggestions(false)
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
    const paidOn = parseDateInputValue(String(formData.get('paidOn') ?? ''))
    if (!paidOn) {
      setError('Enter a valid payment date in DD/MM/YYYY format.')
      return
    }

    try {
      const payment = await requestJson(`/api/employees/${employeeId}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: formData.get('amount'),
          paidOn,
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

  function requestFoodItemRemoval(foodItem) {
    setError('')
    setPendingFoodItemRemoval(foodItem)
  }

  function cancelFoodItemRemoval() {
    if (isRemovingFoodItem) return
    setPendingFoodItemRemoval(null)
  }

  async function confirmFoodItemRemoval() {
    if (!pendingFoodItemRemoval) return
    const foodItemId = pendingFoodItemRemoval.id
    setError('')
    setIsRemovingFoodItem(true)
    try {
      await requestJson(`/api/food-items?id=${encodeURIComponent(foodItemId)}`, { method: 'DELETE' })
      setFoodItems((currentFoodItems) => currentFoodItems.filter((foodItem) => foodItem.id !== foodItemId))
      setPendingFoodItemRemoval(null)
    } catch (requestError) {
      handleRequestError(requestError)
      setPendingFoodItemRemoval(null)
    } finally {
      setIsRemovingFoodItem(false)
    }
  }

  return (
    <main className="dashboard-shell" data-theme={isDarkMode ? 'dark' : 'light'}>
      <header className="dashboard-header">
        <a className="dashboard-brand" href="/" aria-label="Sri Harsha Ruchiram home">
          <BrandMark />
        </a>
        <div className="dashboard-header-actions">
          <button
            aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={isDarkMode}
            className="theme-toggle-button"
            onClick={onThemeToggle}
            title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            type="button"
          >
            {isDarkMode ? (
              <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
                <path d="M20.2 15.4A8.5 8.5 0 0 1 8.6 3.8 8.6 8.6 0 1 0 20.2 15.4Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
              </svg>
            ) : (
              <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.8" />
                <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" />
              </svg>
            )}
          </button>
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
            aria-pressed={activeOption === 'items'}
            className={`option-card ${activeOption === 'items' ? 'is-selected' : ''}`}
            onClick={() => { setActiveOption('items'); setError('') }}
            type="button"
          >
            <span className="option-icon list-icon" aria-hidden="true">▤</span>
            <span className="option-title">View your items</span>
            <span className="option-description">{items.length} {items.length === 1 ? 'item' : 'items'} in your catalog.</span>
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
            aria-pressed={activeOption === 'food'}
            className={`option-card food-menu-option ${activeOption === 'food' ? 'is-selected' : ''}`}
            onClick={() => { setActiveOption('food'); setError('') }}
            type="button"
          >
            <span className="option-icon food-icon" aria-hidden="true">＋</span>
            <span className="option-title">Add food item</span>
            <span className="option-description">Add food items and their prices.</span>
          </button>
          <button
            aria-pressed={activeOption === 'menu'}
            className={`option-card manage-menu-option ${activeOption === 'menu' ? 'is-selected' : ''}`}
            onClick={() => { setActiveOption('menu'); setError('') }}
            type="button"
          >
            <span className="option-icon food-icon" aria-hidden="true">▦</span>
            <span className="option-title">Manage menu</span>
            <span className="option-description">Organize your menu.</span>
          </button>
          <button
            aria-pressed={activeOption === 'food-items'}
            className={`option-card view-food-option ${activeOption === 'food-items' ? 'is-selected' : ''}`}
            onClick={() => { setActiveOption('food-items'); setError('') }}
            type="button"
          >
            <span className="option-icon list-icon" aria-hidden="true">▤</span>
            <span className="option-title">View food items</span>
            <span className="option-description">{foodItems.length} {foodItems.length === 1 ? 'food item' : 'food items'} in your catalog.</span>
          </button>
        </div>

        {error && <p className="dashboard-error" role="alert">{error}</p>}
        {!isLoading && !activeOption && todayDate && <ExpenditureCharts items={items} todayDate={todayDate} />}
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
                    <DateInput defaultValue={todayDate} name="dateAdded" required />
                  </label>
                  <button className="submit-button" type="submit">Save item <span aria-hidden="true">→</span></button>
                </form>
              </div>
            )}

            {activeOption === 'food' && (
              <div className="workspace-panel food-catalog-panel">
                <div className="workspace-heading">
                  <p className="eyebrow">FOOD CATALOG</p>
                  <h2>Add food item</h2>
                  <p>Enter the food item details for your menu.</p>
                </div>
                <form className="workspace-form food-item-form" onSubmit={addFoodItem}>
                  <div className="item-name-field">
                    <div className="item-name-control">
                      <label htmlFor="new-food-item-name">Food item name</label>
                      <input
                        aria-controls="existing-food-item-names"
                        aria-expanded={shouldShowFoodItemNameSuggestions}
                        aria-autocomplete="list"
                        autoComplete="off"
                        id="new-food-item-name"
                        maxLength="100"
                        name="name"
                        onChange={(event) => {
                          const nextName = event.target.value
                          setFoodItemName(nextName)
                          setShowFoodItemNameSuggestions(true)
                          const matchingFoodItem = foodItems.find(
                            (foodItem) => foodItem.name.toLocaleLowerCase() === nextName.trim().toLocaleLowerCase(),
                          )
                          setFoodItemRate(matchingFoodItem ? String(matchingFoodItem.rate) : '')
                        }}
                        placeholder="e.g. Vegetable biryani"
                        required
                        value={foodItemName}
                      />
                      {shouldShowFoodItemNameSuggestions && (
                        <ul className="item-name-suggestions" id="existing-food-item-names">
                          {matchingFoodItemNames.map((name) => (
                            <li key={name}>
                              <button
                                aria-label={`Use existing food item name ${name}`}
                                onClick={() => {
                                  setFoodItemName(name)
                                  const matchingFoodItem = foodItems.find(
                                    (foodItem) => foodItem.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
                                  )
                                  setFoodItemRate(matchingFoodItem ? String(matchingFoodItem.rate) : '')
                                  setShowFoodItemNameSuggestions(false)
                                }}
                                type="button"
                              >
                                <span>{name}</span>
                                <small>{name === exactFoodItemMatch ? 'Already in catalog' : 'Use existing name'}</small>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                  <label className="food-quantity-field" htmlFor="food-item-quantity">
                    Quantity
                    <input id="food-item-quantity" min="1" name="quantity" placeholder="e.g. 25" required step="1" type="number" />
                  </label>
                  <label>
                    Rate per quantity (INR)
                    <input
                      min="0.01"
                      name="rate"
                      onChange={(event) => setFoodItemRate(event.target.value)}
                      placeholder="e.g. 80"
                      required
                      step="0.01"
                      type="number"
                      value={foodItemRate}
                    />
                  </label>
                  <label>
                    Date added
                    <DateInput defaultValue={todayDate} name="dateAdded" required />
                  </label>
                  <label className="food-item-remarks">
                    Remarks
                    <textarea maxLength="500" name="remarks" placeholder="Optional notes about this food item" rows="3" />
                  </label>
                  <button className="submit-button" type="submit">Add food item <span aria-hidden="true">→</span></button>
                </form>
              </div>
            )}

            {activeOption === 'food-items' && (
              <div className="workspace-panel item-catalog-panel">
                <div className="workspace-heading">
                  <p className="eyebrow">FOOD CATALOG</p>
                  <h2>Your food items</h2>
                  <p>{foodItems.length} {foodItems.length === 1 ? 'food item' : 'food items'} in your catalog.</p>
                </div>
                <div className="item-filters">
                  <label className="item-filter-control" htmlFor="food-item-search">
                    Search food items
                    <input
                      id="food-item-search"
                      onChange={(event) => setFoodItemSearch(event.target.value)}
                      placeholder="Search by food item name"
                      type="search"
                      value={foodItemSearch}
                    />
                  </label>
                  <div className="item-filter-control">
                    <label htmlFor="food-item-name-filter">Filter by food item</label>
                    <select
                      id="food-item-name-filter"
                      onChange={(event) => setSelectedFoodItem(event.target.value)}
                      value={selectedFoodItem}
                    >
                      <option value="">All food items</option>
                      {foodItemNames.map((name) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </div>
                  <div aria-label="Filter food items by date" className="item-filter-control item-date-range-control" role="group">
                    <div className="item-date-filter">
                      <label className="item-date-input" htmlFor="food-date-start">
                        Start date
                        <DateInput
                          id="food-date-start"
                          name="food-date-start"
                          onChange={(event) => setFoodDateFilterStart(event.target.value)}
                          value={foodDateFilterStart}
                        />
                      </label>
                      <label className="item-date-input" htmlFor="food-date-end">
                        End date
                        <DateInput
                          id="food-date-end"
                          name="food-date-end"
                          onChange={(event) => setFoodDateFilterEnd(event.target.value)}
                          value={foodDateFilterEnd}
                        />
                      </label>
                      <button
                        aria-label="Reset food item date filters"
                        className="item-date-reset"
                        onClick={() => {
                          setFoodDateFilterStart('')
                          setFoodDateFilterEnd('')
                        }}
                        type="button"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                </div>
                {isFoodDateRangeInvalid && (
                  <p className="dashboard-error" role="alert">Enter valid dates in DD/MM/YYYY format and ensure the end date is on or after the start date.</p>
                )}
                <p aria-live="polite" className="item-result-count">
                  Showing {groupedFoodItems.length} of {foodItemNames.length} {foodItemNames.length === 1 ? 'food item' : 'food items'}
                  {' '}({filteredFoodItems.length} {filteredFoodItems.length === 1 ? 'entry' : 'entries'})
                </p>
                <div className="item-list-summary">
                  <p className="item-total-amount">
                    <span>Total amount</span>
                    <strong>{formatCurrency(filteredFoodItemsTotal)}</strong>
                  </p>
                  <button
                    className="submit-button report-download-button"
                    disabled={filteredFoodItems.length === 0 || isFoodDateRangeInvalid || isDownloadingFoodItemsBill}
                    onClick={downloadFoodItemsBill}
                    type="button"
                  >
                    {isDownloadingFoodItemsBill ? 'Preparing bill…' : 'Download bill'}
                    {!isDownloadingFoodItemsBill && <span aria-hidden="true">↓</span>}
                  </button>
                </div>
                <ul className="record-list item-list">
                  {groupedFoodItems.map((group) => {
                    const isExpanded = expandedFoodItemName === group.key
                    const detailsId = `food-item-additions-${encodeURIComponent(group.key)}`
                    return (
                      <li className="item-group" key={group.key}>
                        <button
                          aria-controls={detailsId}
                          aria-expanded={isExpanded}
                          className="item-group-toggle"
                          onClick={() => setExpandedFoodItemName(isExpanded ? '' : group.key)}
                          type="button"
                        >
                          <span className="item-record-icon" aria-hidden="true">◈</span>
                          <span className="record-details">
                            <strong>{group.name}</strong>
                            <span className="item-group-totals">
                              <span className="item-group-total item-group-price">
                                <small>Total rate</small>
                                <strong>{formatCurrency(group.rate)}</strong>
                              </span>
                              <span className="item-group-total item-group-quantity">
                                <small>Total quantity</small>
                                <strong>{group.quantity}</strong>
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
                                <small>Rate per quantity</small>
                                <strong>{formatCurrency(addition.rate)}</strong>
                                <small className="addition-price-per-unit">
                                  Total rate: {formatCurrency(addition.rate * addition.quantity)}
                                </small>
                              </span>
                              <span className="addition-detail addition-quantity">
                                <small>Quantity</small>
                                <strong>{addition.quantity}</strong>
                              </span>
                              <button
                                aria-label={`Delete ${group.name} entry from ${formatAddedDate(addition.dateAdded ?? addition.createdAt)}`}
                                className="item-removal-button"
                                onClick={() => requestFoodItemRemoval(addition)}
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
                  {foodItems.length === 0 && <li className="empty-state">No food items yet. Choose “Add food item” to create your first entry.</li>}
                  {foodItems.length > 0 && filteredFoodItems.length === 0 && (
                    <li className="empty-state">No food items match your search and filters.</li>
                  )}
                </ul>
              </div>
            )}

            {activeOption === 'menu' && (
              <div className="workspace-panel menu-workspace-panel">
                <div className="workspace-heading">
                  <p className="eyebrow">WEEKLY MENU</p>
                  <h2>Manage menu</h2>
                  <p>Weekly menu overview by meal and day.</p>
                </div>
                <div className="menu-table-actions">
                  {isEditingMenu ? (
                    <>
                      <button
                        className="menu-cancel-button"
                        disabled={isSavingMenu}
                        onClick={cancelMenuEditing}
                        type="button"
                      >
                        Cancel
                      </button>
                      <button
                        className="menu-save-button"
                        disabled={isSavingMenu}
                        onClick={saveWeeklyMenu}
                        type="button"
                      >
                        {isSavingMenu ? 'Saving…' : 'Save'}
                      </button>
                    </>
                  ) : (
                    <button className="menu-edit-button" onClick={startMenuEditing} type="button">
                      Edit
                    </button>
                  )}
                </div>
                <div className="menu-table-wrapper">
                  <table className="menu-table">
                    <thead>
                      <tr>
                        <th scope="col">Meal</th>
                        {WEEK_DAYS.map((day) => (
                          <th key={day} scope="col">{day}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {MENU_MEALS.map((meal) => (
                        <tr key={meal}>
                          <th scope="row">{meal}</th>
                          {WEEK_DAYS.map((day) => (
                            <td key={day}>
                              {isEditingMenu ? (
                                <input
                                  aria-label={`${meal} on ${day}`}
                                  maxLength={100}
                                  onChange={(event) => updateMenuCell(meal, day, event.target.value)}
                                  placeholder="Add menu item"
                                  value={menuDraft[`${meal}:${day}`]}
                                />
                              ) : (
                                weeklyMenu[`${meal}:${day}`] || '—'
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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
                        <DateInput defaultValue={todayDate} name="paidOn" required />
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
                        <DateInput
                          id="item-date-start"
                          name="item-date-start"
                          onChange={(event) => setDateFilterStart(event.target.value)}
                          value={dateFilterStart}
                        />
                      </label>
                      <label className="item-date-input" htmlFor="item-date-end">
                        End date
                        <DateInput
                          id="item-date-end"
                          name="item-date-end"
                          onChange={(event) => setDateFilterEnd(event.target.value)}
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
                  <p className="dashboard-error" role="alert">Enter valid dates in DD/MM/YYYY format and ensure the end date is on or after the start date.</p>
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
        aria-describedby="food-item-removal-description"
        aria-labelledby="food-item-removal-title"
        className="item-confirmation-dialog item-removal-dialog"
        onCancel={(event) => {
          event.preventDefault()
          cancelFoodItemRemoval()
        }}
        ref={foodItemRemovalDialogRef}
      >
        {pendingFoodItemRemoval && (
          <div className="item-confirmation-content">
            <p className="eyebrow">FOOD CATALOG</p>
            <h2 id="food-item-removal-title">Delete this food item entry?</h2>
            <p className="item-confirmation-description" id="food-item-removal-description">
              This will permanently delete this food item entry. This action cannot be undone.
            </p>
            <div className="item-removal-summary">
              <span>Food item</span>
              <strong>{pendingFoodItemRemoval.name}</strong>
              <small>
                {formatAddedDate(pendingFoodItemRemoval.dateAdded ?? pendingFoodItemRemoval.createdAt)}
                {' · '}{pendingFoodItemRemoval.quantity}
                {' · '}{formatCurrency(pendingFoodItemRemoval.rate * pendingFoodItemRemoval.quantity)}
              </small>
            </div>
            <div className="item-confirmation-actions">
              <button
                autoFocus
                className="confirmation-cancel-button"
                disabled={isRemovingFoodItem}
                onClick={cancelFoodItemRemoval}
                type="button"
              >
                Keep item
              </button>
              <button
                className="item-removal-confirm-button"
                disabled={isRemovingFoodItem}
                onClick={confirmFoodItemRemoval}
                type="button"
              >
                {isRemovingFoodItem ? 'Deleting…' : 'Delete food item'}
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
  const [isDarkMode, setIsDarkMode] = useState(false)
  const [isCheckingSession, setIsCheckingSession] = useState(true)
  const [todayDate, setTodayDate] = useState('')
  const [dateSyncError, setDateSyncError] = useState('')
  const syncTodayDate = useCallback((date) => {
    setTodayDate(date)
    setDateSyncError('')
  }, [])

  useEffect(() => {
    let active = true
    requestJson('/api/auth/session')
      .then((session) => {
        if (active) {
          if (isValidIsoDate(session.today)) {
            syncTodayDate(session.today)
          } else {
            setDateSyncError('Could not sync today’s date from the server.')
          }
          if (session.authenticated) setIsAuthenticated(true)
        }
      })
      .catch(() => {
        if (active) {
          setIsAuthenticated(false)
          setDateSyncError('Could not sync today’s date from the server.')
        }
      })
      .finally(() => {
        if (active) setIsCheckingSession(false)
      })
    return () => {
      active = false
    }
  }, [syncTodayDate])

  async function signIn(credentials) {
    const session = await requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    })
    if (isValidIsoDate(session.today)) {
      syncTodayDate(session.today)
    } else {
      setDateSyncError('Could not sync today’s date from the server.')
    }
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
    <div className="app-shell" data-theme={isAuthenticated && isDarkMode ? 'dark' : 'light'}>
      {isCheckingSession ? (
        <main className="session-loading" role="status">Checking your secure session…</main>
      ) : isAuthenticated ? (
        <OwnerDashboard
          isDarkMode={isDarkMode}
          initialDateError={dateSyncError}
          initialTodayDate={todayDate}
          onSignOut={signOut}
          onThemeToggle={() => setIsDarkMode((currentMode) => !currentMode)}
          onTodaySync={syncTodayDate}
        />
      ) : (
        <LoginPage onLogin={signIn} />
      )}
      {!isAuthenticated && !isCheckingSession && dateSyncError && (
        <p className="dashboard-error" role="alert">{dateSyncError}</p>
      )}
      <footer className="site-footer">
        &copy; {todayDate ? `${todayDate.slice(0, 4)} ` : ''}Sri Harsha Ruchiram. All rights reserved.
      </footer>
    </div>
  )
}

export default App

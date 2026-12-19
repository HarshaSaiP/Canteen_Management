export function groupFoodItemsForBill(foodItems) {
  const groupedItems = new Map()

  foodItems.forEach((item) => {
    const key = `${item.name.toLocaleLowerCase()}:${item.rate.toFixed(2)}`
    const existingItem = groupedItems.get(key)
    if (existingItem) {
      existingItem.quantity += item.quantity
      existingItem.totalRate += item.rate * item.quantity
    } else {
      groupedItems.set(key, {
        name: item.name,
        quantity: item.quantity,
        rate: item.rate,
        totalRate: item.rate * item.quantity,
      })
    }
  })

  return [...groupedItems.values()]
}

export function formatFoodInvoiceNumber(date) {
  const year = typeof date === 'string' ? date.slice(0, 4) : date.getFullYear()
  const month = typeof date === 'string'
    ? date.slice(5, 7)
    : String(date.getMonth() + 1).padStart(2, '0')
  return `SHR-${year}/${month}`
}

export function calculateFoodItemBill(foodItems) {
  const subtotalPaise = foodItems.reduce(
    (total, item) => total + Math.round(Number(item.rate) * Number(item.quantity) * 100),
    0,
  )
  const taxPaise = Math.round(subtotalPaise * 0.025)

  return {
    subtotal: subtotalPaise / 100,
    cgst: taxPaise / 100,
    sgst: taxPaise / 100,
    grandTotal: (subtotalPaise + taxPaise * 2) / 100,
  }
}

function underThousandInWords(value) {
  const ones = [
    'Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ]
  const tens = [
    '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety',
  ]
  const words = []

  if (value >= 100) {
    words.push(ones[Math.floor(value / 100)], 'Hundred')
    value %= 100
  }
  if (value >= 20) {
    words.push(tens[Math.floor(value / 10)])
    value %= 10
  }
  if (value > 0) words.push(ones[value])

  return words.join(' ')
}

function indianIntegerInWords(value) {
  if (value === 0) return 'Zero'

  const scales = [
    [100000000000, 'Kharab'],
    [1000000000, 'Arab'],
    [10000000, 'Crore'],
    [100000, 'Lakh'],
    [1000, 'Thousand'],
  ]
  const words = []

  for (const [scale, label] of scales) {
    if (value >= scale) {
      const quotient = Math.floor(value / scale)
      words.push(underThousandInWords(quotient), label)
      value %= scale
    }
  }
  if (value > 0) words.push(underThousandInWords(value))

  return words.join(' ')
}

export function amountInIndianWords(amount) {
  const totalPaise = Math.round(Number(amount) * 100)
  const rupees = Math.floor(totalPaise / 100)
  const paise = totalPaise % 100
  const rupeeWords = `${indianIntegerInWords(rupees)} Rupees`

  return paise > 0
    ? `${rupeeWords} and ${indianIntegerInWords(paise)} Paise Only`
    : `${rupeeWords} Only`
}

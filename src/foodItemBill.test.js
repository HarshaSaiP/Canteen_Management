import assert from 'node:assert/strict'
import test from 'node:test'
import {
  amountInIndianWords,
  calculateFoodItemBill,
  formatFoodInvoiceNumber,
  groupFoodItemsForBill,
} from './foodItemBill.js'

test('bill combines same-name food entries at the same rate only', () => {
  const items = groupFoodItemsForBill([
    { name: 'Samosa', quantity: 3, rate: 10 },
    { name: 'samosa', quantity: 2, rate: 10 },
    { name: 'Samosa', quantity: 4, rate: 12 },
  ])

  assert.deepEqual(items, [
    { name: 'Samosa', quantity: 5, rate: 10, totalRate: 50 },
    { name: 'Samosa', quantity: 4, rate: 12, totalRate: 48 },
  ])
})

test('bill number uses the year and zero-padded month', () => {
  assert.equal(formatFoodInvoiceNumber(new Date(2026, 0, 18)), 'SHR-2026/01')
  assert.equal(formatFoodInvoiceNumber(new Date(2026, 1, 18)), 'SHR-2026/02')
  assert.equal(formatFoodInvoiceNumber('2026-12-19'), 'SHR-2026/12')
})

test('bill calculates each 2.5% tax from the item subtotal', () => {
  assert.deepEqual(calculateFoodItemBill([
    { quantity: 2, rate: 100 },
    { quantity: 1, rate: 50 },
  ]), {
    subtotal: 250,
    cgst: 6.25,
    sgst: 6.25,
    grandTotal: 262.5,
  })
})

test('bill rounds GST to paise and converts the grand total to Indian words', () => {
  const totals = calculateFoodItemBill([{ quantity: 1, rate: 99.99 }])

  assert.deepEqual(totals, {
    subtotal: 99.99,
    cgst: 2.5,
    sgst: 2.5,
    grandTotal: 104.99,
  })
  assert.equal(amountInIndianWords(totals.grandTotal), 'One Hundred Four Rupees and Ninety Nine Paise Only')
  assert.equal(amountInIndianWords(100000), 'One Lakh Rupees Only')
})

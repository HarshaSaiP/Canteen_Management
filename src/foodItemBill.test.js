import assert from 'node:assert/strict'
import test from 'node:test'
import { groupFoodItemsForBill } from './foodItemBill.js'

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

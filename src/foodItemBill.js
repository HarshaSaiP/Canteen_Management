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

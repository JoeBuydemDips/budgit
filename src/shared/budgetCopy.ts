import type { Budget, BudgetItem } from './types'

export function getBudgetCopyItems(budget: Budget, items: BudgetItem[]) {
  const itemsById = new Map(items.map((item) => [item.id, item]))

  return budget.allocations.flatMap((allocation) => {
    const item = itemsById.get(allocation.itemId)
    return item ? [{ item, allocation }] : []
  })
}

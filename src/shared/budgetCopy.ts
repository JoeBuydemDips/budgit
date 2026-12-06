import type { Budget, BudgetItem } from './types'
import { getBudgetCategories } from './budgetCategories'

export function getBudgetCopyItems(
  budget: Budget,
  items: BudgetItem[],
  categories = getBudgetCategories(budget, items)
) {
  const itemsById = new Map(items.map((item) => [item.id, item]))
  const allocationsById = new Map(
    budget.allocations.map((allocation) => [allocation.itemId, allocation])
  )

  return categories
    .filter((category) => !category.archived)
    .flatMap((category) =>
      category.itemIds.flatMap((id) => {
        const item = itemsById.get(id)
        const allocation = allocationsById.get(id)
        return item && allocation ? [{ item, allocation, category }] : []
      })
    )
}

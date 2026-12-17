import type { BudgetCategory, Transaction } from '../../../shared/types'

// Recovered items can exist in the global item list but have no place in the selected plan.
export function outsidePlan(
  tx: Transaction,
  categories: Map<string, BudgetCategory>,
  uncategorizedId?: string
): boolean {
  return (
    !tx.transfer && tx.amount > 0 && (!categories.has(tx.itemId) || tx.itemId === uncategorizedId)
  )
}

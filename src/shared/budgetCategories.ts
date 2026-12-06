import {
  GROUP_COLORS,
  type Budget,
  type BudgetCategory,
  type BudgetItem,
  type Group
} from './types'

const DEFAULT_CATEGORIES: { id: Group; name: string }[] = [
  { id: 'GIVING', name: 'Giving' },
  { id: 'SAVINGS', name: 'Savings' },
  { id: 'NEEDS', name: 'Housing & Utilities' },
  { id: 'FOOD', name: 'Food' },
  { id: 'WANTS', name: 'Lifestyle' },
  { id: 'DEBT', name: 'Debt' },
  { id: 'MISC', name: 'Miscellaneous' }
]

const OTHER_CATEGORY = { id: 'unassigned-category', name: 'Other items', color: GROUP_COLORS.MISC }

export function getBudgetCategories(
  budget: Budget | null | undefined,
  items: BudgetItem[]
): BudgetCategory[] {
  const allocatedIds = new Set(budget?.allocations.map(({ itemId }) => itemId))
  const knownIds = new Set(items.map(({ id }) => id))
  const assignedIds = new Set<string>()
  const defaults = DEFAULT_CATEGORIES.map(({ id, name }) => ({
    id,
    name,
    color: GROUP_COLORS[id],
    itemIds: []
  }))
  const categories = (budget?.categories ?? defaults).map((category) => ({
    ...category,
    itemIds: category.itemIds.filter((id) => {
      if (!allocatedIds.has(id) || !knownIds.has(id) || assignedIds.has(id)) return false
      assignedIds.add(id)
      return true
    })
  }))
  const categoriesById = new Map(categories.map((category) => [category.id, category]))
  const remainingItems = items
    .filter(({ id }) => allocatedIds.has(id) && !assignedIds.has(id))
    .sort((a, b) => a.sortOrder - b.sortOrder)

  for (const item of remainingItems) {
    let category = categoriesById.get(item.group) ?? categoriesById.get(OTHER_CATEGORY.id)
    if (!category) {
      category = { ...OTHER_CATEGORY, itemIds: [] }
      categories.push(category)
      categoriesById.set(category.id, category)
    }
    category.itemIds.push(item.id)
  }

  return categories
}

export function getCategoriesByItem(categories: BudgetCategory[]): Map<string, BudgetCategory> {
  return new Map(categories.flatMap((category) => category.itemIds.map((id) => [id, category])))
}

export function getBudgetItemColor(
  item: BudgetItem | undefined,
  categoriesByItem: Map<string, BudgetCategory>
): string | undefined {
  return item && (categoriesByItem.get(item.id)?.color ?? GROUP_COLORS[item.group])
}

export function getBudgetDisplayItems(budget: Budget | null, items: BudgetItem[]): BudgetItem[] {
  const names = new Map(budget?.allocations.map(({ itemId, name }) => [itemId, name]))
  return items.map((item) => {
    const name = names.get(item.id)
    return name ? { ...item, name } : item
  })
}

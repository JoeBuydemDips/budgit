import { duplicateIndex } from '../shared/transactionEntry'
import type { ImportChoice } from '../shared/types'
import { canPair } from '../shared/cardPayments'
import type { PaymentDecision } from '../shared/types'
import Store from 'electron-store'
import { v4 as uuidv4 } from 'uuid'
import {
  StoreSchema,
  Budget,
  BudgetAllocationUpdate,
  IncomeSourceUpdate,
  BudgetCategoryChange,
  Transaction,
  BudgetItem,
  AppSettings,
  BudgetWithComputed,
  DEFAULT_ITEMS,
  DEFAULT_SETTINGS,
  GROUP_COLORS,
  Allocation,
  ChatMessage,
  ChatSession,
  CsvImportProfile
} from '../shared/types'
import { learnItemMapping } from '../shared/categoryInference'
import { getBudgetCopyItems } from '../shared/budgetCopy'
import { getBudgetCategories } from '../shared/budgetCategories'
import type { ParsedBudgetLayout } from './csv'

// Migration: Convert old 'categories' key to 'items' and update allocations
// This migration runs ONCE and stores a version flag to prevent re-running
function migrateStore(storeInstance: Store<StoreSchema>): void {
  // Check if migration has already been completed
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rawData = storeInstance.store as any

  // If migration is already done (version 2+), skip everything
  if (rawData.migrationVersion && rawData.migrationVersion >= 2) {
    return
  }

  console.log('Running one-time data migration...')

  // Migrate categories -> items (if categories exists with data, use it instead of defaults)
  if (
    'categories' in rawData &&
    Array.isArray(rawData.categories) &&
    rawData.categories.length > 0
  ) {
    console.log('Migrating categories to items...')
    storeInstance.set('items', rawData.categories as BudgetItem[])
    // Properly delete the old key from the store file
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ;(storeInstance as any).delete('categories')
  }

  // Migrate items: type -> group (old terminology)
  const currentItems = storeInstance.get('items')
  let needsItemMigration = false
  const migratedItems = currentItems.map((item) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawItem = item as any
    if ('type' in rawItem && !('group' in rawItem)) {
      needsItemMigration = true
      const { type, ...rest } = rawItem
      return { ...rest, group: type }
    }
    return item
  })

  if (needsItemMigration) {
    console.log('Migrating items from type to group...')
    storeInstance.set('items', migratedItems)
  }

  // Migrate allocations: categoryId -> itemId
  const budgets = storeInstance.get('budgets')
  let needsBudgetMigration = false
  const migratedBudgets = budgets.map((budget) => {
    const migratedAllocations = budget.allocations.map((alloc) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rawAlloc = alloc as any
      if ('categoryId' in rawAlloc && !('itemId' in rawAlloc)) {
        needsBudgetMigration = true
        return {
          ...alloc,
          itemId: rawAlloc.categoryId as string
        }
      }
      return alloc
    })
    return { ...budget, allocations: migratedAllocations }
  })

  if (needsBudgetMigration) {
    console.log('Migrating budget allocations from categoryId to itemId...')
    storeInstance.set('budgets', migratedBudgets)
  }

  // Migrate learnedMappings: categoryId -> itemId
  const mappings = storeInstance.get('learnedMappings')
  let needsMappingMigration = false
  const migratedMappings = mappings.map((mapping) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawMapping = mapping as any
    if ('categoryId' in rawMapping && !('itemId' in rawMapping)) {
      needsMappingMigration = true
      return {
        ...mapping,
        itemId: rawMapping.categoryId as string
      }
    }
    return mapping
  })

  if (needsMappingMigration) {
    console.log('Migrating learned mappings from categoryId to itemId...')
    storeInstance.set('learnedMappings', migratedMappings)
  }

  // Migrate transactions: categoryId -> itemId
  const transactions = storeInstance.get('transactions')
  let needsTransactionMigration = false
  const migratedTransactions = transactions.map((tx) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawTx = tx as any
    if ('categoryId' in rawTx && !('itemId' in rawTx)) {
      needsTransactionMigration = true
      return {
        ...tx,
        itemId: rawTx.categoryId as string
      }
    }
    return tx
  })

  if (needsTransactionMigration) {
    console.log('Migrating transactions from categoryId to itemId...')
    storeInstance.set('transactions', migratedTransactions)
  }

  // Recovery: Find orphaned item references and create placeholder items for them
  const items = storeInstance.get('items')
  const itemIds = new Set(items.map((item) => item.id))
  const orphanedIds = new Set<string>()

  // Find orphaned allocations
  for (const budget of storeInstance.get('budgets')) {
    for (const alloc of budget.allocations) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const id = (alloc as any).itemId || (alloc as any).categoryId
      if (id && !itemIds.has(id)) {
        orphanedIds.add(id)
      }
    }
  }

  // Find orphaned transactions
  for (const tx of storeInstance.get('transactions')) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const id = (tx as any).itemId || (tx as any).categoryId
    if (id && !itemIds.has(id)) {
      orphanedIds.add(id)
    }
  }

  // Create placeholder items for orphans so they show in the UI
  if (orphanedIds.size > 0) {
    console.log(`Creating ${orphanedIds.size} placeholder items for orphaned references...`)
    const newItems = [...items]
    let sortOrder = items.length
    for (const orphanId of orphanedIds) {
      newItems.push({
        id: orphanId,
        name: `Recovered Item (${orphanId.slice(0, 8)})`,
        group: 'MISC',
        rolloverEnabled: false,
        sortOrder: sortOrder++
      })
    }
    storeInstance.set('items', newItems)
    console.log('Placeholder items created. Please rename them in Settings.')
  }

  // Mark migration as complete so it doesn't run again
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ;(storeInstance as any).set('migrationVersion', 2)
  console.log('Migration complete.')
}

// Create the store with schema defaults
// Note: Internal storage uses legacy keys for backward compatibility
const store = new Store<StoreSchema>({
  name: 'budgit-data',
  defaults: {
    items: DEFAULT_ITEMS,
    budgets: [],
    transactions: [],
    settings: DEFAULT_SETTINGS,
    learnedMappings: [],
    chatSessions: [],
    currentSessionId: null,
    csvImportProfiles: []
  }
})

// Run migration on startup
migrateStore(store)

// ============== Settings ==============
export function getSettings(): AppSettings {
  return store.get('settings')
}

export function updateSettings(settings: Partial<AppSettings>): AppSettings {
  const current = store.get('settings')
  const updated = { ...current, ...settings }
  store.set('settings', updated)
  return updated
}

// ============== Budget Items ==============
export function getItems(): BudgetItem[] {
  return store.get('items').sort((a, b) => a.sortOrder - b.sortOrder)
}

export function addItem(item: Omit<BudgetItem, 'id'>): BudgetItem {
  const items = store.get('items')
  const newItem: BudgetItem = {
    ...item,
    id: uuidv4()
  }
  store.set('items', [...items, newItem])
  return newItem
}

export function updateItem(id: string, updates: Partial<BudgetItem>): BudgetItem | null {
  const items = store.get('items')
  const index = items.findIndex((c) => c.id === id)
  if (index === -1) return null

  const updated = { ...items[index], ...updates }
  items[index] = updated
  store.set('items', items)
  return updated
}

export function deleteItem(id: string): boolean {
  const items = store.get('items')
  const filtered = items.filter((c) => c.id !== id)
  if (filtered.length === items.length) return false
  store.set('items', filtered)

  // Clean up allocations in all budgets
  const budgets = store.get('budgets')
  const updatedBudgets = budgets.map((budget) => {
    const filteredAllocations = budget.allocations.filter((a) => a.itemId !== id)
    if (filteredAllocations.length !== budget.allocations.length) {
      const totalPlanned = filteredAllocations.reduce((sum, a) => sum + a.planned, 0)
      return {
        ...budget,
        allocations: filteredAllocations,
        isBalanced: budget.incomeTotal === totalPlanned,
        updatedAt: new Date().toISOString()
      }
    }
    return budget
  })
  store.set('budgets', updatedBudgets)
  return true
}

export function removeItemFromBudget(month: string, itemId: string): boolean {
  const budget = getBudgetByMonth(month)
  if (!budget) return false

  const filteredAllocations = budget.allocations.filter((a) => a.itemId !== itemId)
  if (filteredAllocations.length === budget.allocations.length) return false

  updateBudget(month, { allocations: filteredAllocations })
  return true
}

export function cleanupOrphanedAllocations(): {
  cleanedBudgets: number
  removedAllocations: number
} {
  const items = store.get('items')
  const itemIds = new Set(items.map((c) => c.id))
  const budgets = store.get('budgets')
  let cleanedBudgets = 0
  let removedAllocations = 0

  const updatedBudgets = budgets.map((budget) => {
    const originalLength = budget.allocations.length
    const filteredAllocations = budget.allocations.filter((a) => itemIds.has(a.itemId))
    const removed = originalLength - filteredAllocations.length
    if (removed > 0) {
      cleanedBudgets++
      removedAllocations += removed
      const totalPlanned = filteredAllocations.reduce((sum, a) => sum + a.planned, 0)
      return {
        ...budget,
        allocations: filteredAllocations,
        isBalanced: budget.incomeTotal === totalPlanned,
        updatedAt: new Date().toISOString()
      }
    }
    return budget
  })

  store.set('budgets', updatedBudgets)
  return { cleanedBudgets, removedAllocations }
}

export function reorderItems(itemIds: string[]): void {
  const items = store.get('items')
  const updated = items.map((item) => {
    const newIndex = itemIds.indexOf(item.id)
    if (newIndex !== -1) {
      return { ...item, sortOrder: newIndex }
    }
    return item
  })
  store.set('items', updated)
}

export interface ImportItemsResult {
  success: boolean
  imported: number
  updated: number
  errors: string[]
}

export interface ImportItemData {
  id: string
  name: string
  group: BudgetItem['group']
  rolloverEnabled: boolean
  sortOrder: number
}

export function importItems(
  itemsToImport: ImportItemData[],
  mode: 'merge' | 'replace' = 'merge'
): ImportItemsResult {
  const existingItems = store.get('items')
  const existingIds = new Set(existingItems.map((c) => c.id))

  const errors: string[] = []
  let imported = 0
  let updated = 0

  if (mode === 'replace') {
    // Replace all items
    const newItems: BudgetItem[] = itemsToImport.map((c) => ({
      id: c.id,
      name: c.name,
      group: c.group,
      rolloverEnabled: c.rolloverEnabled,
      sortOrder: c.sortOrder
    }))
    store.set('items', newItems)
    imported = newItems.length
  } else {
    // Merge - update existing, add new
    const itemMap = new Map(existingItems.map((c) => [c.id, c]))

    for (const item of itemsToImport) {
      if (existingIds.has(item.id)) {
        // Update existing
        itemMap.set(item.id, {
          id: item.id,
          name: item.name,
          group: item.group,
          rolloverEnabled: item.rolloverEnabled,
          sortOrder: item.sortOrder
        })
        updated++
      } else {
        // Add new
        itemMap.set(item.id, {
          id: item.id,
          name: item.name,
          group: item.group,
          rolloverEnabled: item.rolloverEnabled,
          sortOrder: item.sortOrder
        })
        imported++
      }
    }

    store.set('items', Array.from(itemMap.values()))
  }

  return {
    success: errors.length === 0,
    imported,
    updated,
    errors
  }
}

// ============== Budgets ==============
export function getBudgets(): Budget[] {
  return store.get('budgets')
}

export function getBudgetsByMonths(months: string[]): Budget[] {
  const budgets = store.get('budgets')
  return budgets.filter((b) => months.includes(b.month))
}

export function getBudgetByMonth(month: string): Budget | null {
  const budgets = store.get('budgets')
  return budgets.find((b) => b.month === month) || null
}

export function createBudget(month: string, incomeTotal: number, copyFromMonth?: string): Budget {
  const budgets = store.get('budgets')

  // Check if budget already exists for this month
  const existing = budgets.find((b) => b.month === month)
  if (existing) {
    return existing
  }

  let allocations: Allocation[] = []
  const source = budgets.find((budget) => budget.month === copyFromMonth)
  if (copyFromMonth && !source) {
    throw new Error('The source budget is no longer available. Choose another month.')
  }

  const incomeSources = (source?.incomeSources ?? []).map((income) => ({ ...income, received: 0 }))
  const [firstIncome, ...otherIncome] = incomeSources
  if (firstIncome) {
    // Keep the other income sources as planned and apply edits to the first source.
    const otherTotal = otherIncome.reduce((sum, income) => sum + income.planned, 0)
    firstIncome.planned = Math.max(0, incomeTotal - otherTotal)
    incomeTotal = Math.max(incomeTotal, otherTotal)
  } else {
    incomeSources.push({ id: uuidv4(), name: 'Primary Income', planned: incomeTotal, received: 0 })
  }

  let categories: Budget['categories']
  if (source) {
    const spentByItem = new Map<string, number>()
    for (const transaction of getTransactionsByMonth(source.month)) {
      if (transaction.transfer) continue
      const spent = spentByItem.get(transaction.itemId) ?? 0
      spentByItem.set(transaction.itemId, spent + transaction.amount)
    }
    const items = store.get('items')
    const sourceCategories = getBudgetCategories(source, items)
    const copiedItems = getBudgetCopyItems(source, items, sourceCategories)
    allocations = copiedItems.map(({ item, allocation }) => ({
      itemId: item.id,
      ...(allocation.name && { name: allocation.name }),
      planned: allocation.planned,
      spent: 0,
      carryover: item.rolloverEnabled
        ? Math.max(0, allocation.planned - (spentByItem.get(item.id) ?? 0))
        : 0
    }))
    const copiedIds = new Set(allocations.map(({ itemId }) => itemId))
    categories = sourceCategories
      .filter((category) => !category.archived)
      .map((category) => ({
        ...category,
        itemIds: category.itemIds.filter((id) => copiedIds.has(id))
      }))
  }

  const totalPlanned = allocations.reduce((sum, a) => sum + a.planned, 0)

  const newBudget: Budget = {
    id: uuidv4(),
    month,
    incomeTotal,
    incomeSources,
    allocations,
    ...(categories && { categories }),
    isBalanced: incomeTotal === totalPlanned,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }

  store.set('budgets', [...budgets, newBudget])
  return newBudget
}

export function updateBudget(
  month: string,
  updates: Partial<Pick<Budget, 'incomeTotal' | 'allocations' | 'incomeSources'>>
): Budget | null {
  const budgets = store.get('budgets')
  const index = budgets.findIndex((b) => b.month === month)
  if (index === -1) return null

  const current = budgets[index]
  const newAllocations = updates.allocations || current.allocations
  const newIncomeSources = updates.incomeSources || current.incomeSources || []
  const newIncome = updates.incomeTotal !== undefined ? updates.incomeTotal : current.incomeTotal
  const totalPlanned = newAllocations.reduce((sum, a) => sum + a.planned, 0)

  const updated: Budget = {
    ...current,
    incomeTotal: newIncome,
    incomeSources: newIncomeSources,
    allocations: newAllocations,
    isBalanced: newIncome === totalPlanned,
    updatedAt: new Date().toISOString()
  }

  budgets[index] = updated
  store.set('budgets', budgets)
  return updated
}

export function changeBudgetCategory(month: string, change: BudgetCategoryChange): void {
  const budgets = store.get('budgets')
  const budget = budgets.find((entry) => entry.month === month)
  if (!budget) throw new Error('This budget is no longer available.')
  const categories = getBudgetCategories(budget, store.get('items'))
  const category = 'categoryId' in change && categories.find(({ id }) => id === change.categoryId)

  if (change.type === 'reorder-categories') {
    const active = categories.filter((entry) => !entry.archived)
    if (
      !isReorderedList(
        active.map(({ id }) => id),
        change.categoryIds
      )
    ) {
      throw new Error('The categories changed. Try reordering them again.')
    }
    const byId = new Map(active.map((entry) => [entry.id, entry]))
    const ordered = change.categoryIds.map((id) => byId.get(id)!)
    let index = 0
    budget.categories = categories.map((entry) => (entry.archived ? entry : ordered[index++]))
  } else if (change.type === 'add' || change.type === 'edit') {
    if (change.type === 'edit' && !category)
      throw new Error('This category is no longer available.')
    const name = (change.name ?? (category ? category.name : '')).trim()
    const color = change.color ?? (category ? category.color : '')
    if (!name || name.length > 60 || /[\r\n]/.test(name) || !/^#[\da-f]{6}$/i.test(color)) {
      throw new Error('Enter a category name and choose a color.')
    }
    const icon = change.icon
    if (icon != null && (typeof icon !== 'string' || !/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(icon))) {
      throw new Error('Choose a valid category icon.')
    }
    if (category) {
      if (icon === null) delete category.icon
      else if (icon !== undefined) category.icon = icon
      category.name = name
      category.color = color
    } else {
      categories.push({ id: uuidv4(), name, color, ...(icon ? { icon } : {}), itemIds: [] })
    }
  } else {
    if (!category) throw new Error('This category is no longer available.')
    switch (change.type) {
      case 'archive':
      case 'restore':
        category.archived = change.type === 'archive'
        break
      case 'reorder': {
        const active = categories.filter((entry) => !entry.archived)
        const from = active.indexOf(category)
        const adjacent = active[from + change.direction]
        if (from === -1 || !adjacent) return
        const currentIndex = categories.indexOf(category)
        const adjacentIndex = categories.indexOf(adjacent)
        categories[currentIndex] = adjacent
        categories[adjacentIndex] = category
        break
      }
      case 'move-item': {
        const from = categories.find((entry) => entry.itemIds.includes(change.itemId))
        if (!from || category.archived) throw new Error('Choose an active category for this item.')
        if (from === category) return
        from.itemIds = from.itemIds.filter((id) => id !== change.itemId)
        category.itemIds.push(change.itemId)
        break
      }
      case 'reorder-items': {
        if (!isReorderedList(category.itemIds, change.itemIds)) {
          throw new Error('The items in this category changed. Try again.')
        }
        category.itemIds = change.itemIds
        break
      }
    }
  }

  if (change.type !== 'reorder-categories') budget.categories = categories
  budget.updatedAt = new Date().toISOString()
  store.set('budgets', budgets)
}

function isReorderedList(current: string[], requested: string[]): boolean {
  const ids = new Set(current)
  return (
    requested.length === ids.size &&
    new Set(requested).size === requested.length &&
    requested.every((id) => ids.has(id))
  )
}

export function updateBudgetAllocation(
  month: string,
  itemId: string,
  changes: BudgetAllocationUpdate
): void {
  const budgets = store.get('budgets')
  const budget = budgets.find((entry) => entry.month === month)
  const allocation = budget?.allocations.find((entry) => entry.itemId === itemId)
  if (!budget || !allocation) throw new Error('This item is no longer in the budget.')

  if (changes.name !== undefined) {
    const name = changes.name.trim()
    if (!name || /[\r\n]/.test(name)) throw new Error('Enter an item name.')
    allocation.name = name
  }
  if (changes.planned !== undefined) {
    if (!Number.isFinite(changes.planned) || changes.planned < 0) {
      throw new Error('Enter a valid planned amount.')
    }
    allocation.planned = changes.planned
    const totalPlanned = budget.allocations.reduce((sum, entry) => sum + entry.planned, 0)
    budget.isBalanced = budget.incomeTotal === totalPlanned
  }
  budget.updatedAt = new Date().toISOString()
  store.set('budgets', budgets)
}

export function updateBudgetIncomeSource(
  month: string,
  sourceId: string,
  changes: IncomeSourceUpdate
): void {
  const budget = getBudgetByMonth(month)
  if (!budget) throw new Error('This budget is no longer available.')
  const sources = budget.incomeSources ?? [
    { id: 'default', name: 'Income', planned: budget.incomeTotal, received: 0 }
  ]
  const source = sources.find(({ id }) => id === sourceId)
  if (!source) throw new Error('This income source is no longer in the budget.')
  const name = changes.name?.trim() ?? source.name
  const planned = changes.planned ?? source.planned
  const received = changes.received ?? source.received
  if (!name) throw new Error('Enter an income source name.')
  if (
    (changes.planned !== undefined && (!Number.isFinite(planned) || planned < 0)) ||
    (changes.received !== undefined && (!Number.isFinite(received) || received < 0))
  ) {
    throw new Error('Enter a valid income amount.')
  }
  const incomeSources = sources.map((entry) =>
    entry === source ? { ...entry, name, planned, received } : entry
  )
  updateBudget(month, {
    incomeSources,
    incomeTotal: incomeSources.reduce((sum, entry) => sum + entry.planned, 0)
  })
}

export function addItemToBudget(month: string, categoryId: string, name: string): BudgetItem {
  const budgets = store.get('budgets')
  const budget = budgets.find((entry) => entry.month === month)
  if (!budget) throw new Error('This budget is no longer available.')

  const items = store.get('items')
  const categories = getBudgetCategories(budget, items)
  const category = categories.find(({ id, archived }) => id === categoryId && !archived)
  if (!category) throw new Error('Choose an active category for this item.')
  name = name.trim()
  if (!name) throw new Error('Enter an item name.')

  const item: BudgetItem = {
    id: uuidv4(),
    name,
    group: Object.hasOwn(GROUP_COLORS, categoryId) ? (categoryId as BudgetItem['group']) : 'MISC',
    rolloverEnabled: false,
    sortOrder: items.length
  }
  category.itemIds.push(item.id)
  budget.allocations.push({ itemId: item.id, planned: 0, spent: 0, carryover: 0 })
  budget.categories = categories
  budget.updatedAt = new Date().toISOString()
  store.set({ items: [...items, item], budgets })
  return item
}

export function deleteBudget(month: string): boolean {
  const budgets = store.get('budgets')
  const filtered = budgets.filter((b) => b.month !== month)
  if (filtered.length === budgets.length) return false
  store.set('budgets', filtered)
  return true
}

// ============== Transactions ==============
export function getTransactions(): Transaction[] {
  return store.get('transactions')
}

export function getTransactionsByDateRange(startDate?: string, endDate?: string): Transaction[] {
  const transactions = store.get('transactions')
  return transactions.filter((t) => {
    if (startDate && t.date < startDate) return false
    if (endDate && t.date > endDate) return false
    return true
  })
}

export function getTransactionsByMonth(month: string): Transaction[] {
  return store.get('transactions').filter((t) => t.budgetMonth === month)
}

export function paymentMatches(id: string): Transaction[] {
  const rows = getTransactions()
  const tx = rows.find((row) => row.id === id)
  if (!tx) return []
  if (tx.purpose) return []
  if (tx.transfer?.peerId) return rows.filter((row) => row.id === tx.transfer?.peerId)
  return rows.filter((row) => !row.paymentDismissed && canPair(tx, row))
}

// Recheck both sides at confirmation time. Keep their original dates, items and amounts.
export function reviewPayment(id: string, decision: PaymentDecision, peerId?: string): void {
  const rows = getTransactions()
  const tx = rows.find((row) => row.id === id)
  if (!tx) throw new Error('Transaction no longer available.')
  if (tx.purpose && !(decision === 'undo' && tx.purpose === 'transfer'))
    throw new Error('This entry already has a payment purpose.')
  const affected = [tx]
  if (decision === 'undo') {
    if (tx.transfer?.peerId) {
      const peer = rows.find((row) => row.id === tx.transfer?.peerId)
      if (peer?.transfer?.peerId === id) {
        delete peer.transfer
        affected.push(peer)
      }
    }
    delete tx.transfer
    if (tx.purpose === 'transfer') {
      delete tx.purpose
      delete tx.rememberPurpose
    }
    delete tx.paymentDismissed
  } else if (decision === 'dismiss' && !tx.transfer) {
    tx.paymentDismissed = true
  } else if (decision === 'transfer' && !tx.transfer?.peerId) {
    if (peerId) {
      const peer = rows.find((row) => row.id === peerId)
      if (!peer || peer.paymentDismissed || !canPair(tx, peer))
        throw new Error('This payment match is no longer available.')
      peer.transfer = { peerId: id }
      affected.push(peer)
    }
    tx.transfer = peerId ? { peerId } : {}
    delete tx.paymentDismissed
  } else throw new Error('Review the transaction again.')
  const budgets = getBudgets()
  for (const budget of budgets) {
    const changed = affected.filter((row) => row.budgetMonth === budget.month)
    if (!changed.length || decision === 'dismiss') continue
    for (const allocation of budget.allocations) {
      if (!changed.some((row) => row.itemId === allocation.itemId)) continue
      allocation.spent = rows
        .filter(
          (row) =>
            !row.transfer && row.budgetMonth === budget.month && row.itemId === allocation.itemId
        )
        .reduce((sum, row) => sum + row.amount, 0)
    }
  }
  store.set({ transactions: rows, budgets })
}

export function addTransaction(transaction: Omit<Transaction, 'id' | 'createdAt'>): Transaction {
  const transactions = store.get('transactions')
  if (transaction.transfer || transaction.paymentDismissed)
    throw new Error('Review payments separately.')
  const newTransaction: Transaction = {
    ...transaction,
    id: uuidv4(),
    createdAt: new Date().toISOString()
  }
  store.set('transactions', [...transactions, newTransaction])

  // Update spent amount in budget
  updateBudgetSpent(transaction.budgetMonth)

  return newTransaction
}

export function updateTransaction(
  id: string,
  updates: Partial<Omit<Transaction, 'id' | 'createdAt'>>
): Transaction | null {
  const transactions = store.get('transactions')
  const index = transactions.findIndex((t) => t.id === id)
  if (index === -1) return null

  const oldTransaction = transactions[index]
  if (oldTransaction.transfer || 'transfer' in updates || 'paymentDismissed' in updates)
    throw new Error('Undo the transfer before editing.')
  const updated = { ...oldTransaction, ...updates }
  if (updated.description !== oldTransaction.description) {
    delete updated.merchant
    delete updated.paymentHint
  }
  if (
    updated.description !== oldTransaction.description ||
    updated.accountId !== oldTransaction.accountId ||
    Math.sign(updated.amount) !== Math.sign(oldTransaction.amount)
  ) {
    delete updated.rememberPurpose
    delete updated.purpose
  }
  transactions[index] = updated
  if (
    oldTransaction.bankRef &&
    (updated.amount !== oldTransaction.amount ||
      updated.date.slice(0, 10) !== oldTransaction.date.slice(0, 10))
  ) {
    // Remember the original bank values so the user's own edit isn't reported as a new correction.
    const bankDecisions = getBankDecisions()
    bankDecisions[oldTransaction.bankRef] ??= {
      kind: 'resolved',
      status: 'posted',
      date: oldTransaction.date.slice(0, 10),
      amount: oldTransaction.amount
    }
    store.set({ transactions, bankDecisions })
  } else store.set('transactions', transactions)

  // Update spent amounts in affected budgets
  updateBudgetSpent(oldTransaction.budgetMonth)
  if (updates.budgetMonth && updates.budgetMonth !== oldTransaction.budgetMonth) {
    updateBudgetSpent(updates.budgetMonth)
  }

  return updated
}

export function getBankDecisions(): import('../shared/bank').BankDecisions {
  return store.get('bankDecisions') ?? {}
}
export function saveBankDecisions(decisions: import('../shared/bank').BankDecisions): void {
  store.set('bankDecisions', decisions)
}

export function deleteTransaction(id: string): boolean {
  const transactions = store.get('transactions')
  const transaction = transactions.find((t) => t.id === id)
  if (!transaction) return false

  if (transaction.transfer) throw new Error('Undo the transfer before deleting.')
  const filtered = transactions.filter((t) => t.id !== id)
  if (transaction.bankRef) {
    const decisions = getBankDecisions()
    const prior = decisions[transaction.bankRef]
    decisions[transaction.bankRef] = {
      kind: 'ignored',
      status: prior?.status ?? 'posted',
      date: prior?.date ?? transaction.date.slice(0, 10),
      amount: prior?.amount ?? transaction.amount
    }
    store.set({ transactions: filtered, bankDecisions: decisions })
  } else store.set('transactions', filtered)

  // Update spent amount in budget
  updateBudgetSpent(transaction.budgetMonth)

  return true
}

// Unassign a transaction from its category (move to uncategorized)
export function unassignTransaction(id: string): Transaction | null {
  const transactions = store.get('transactions')
  const index = transactions.findIndex((t) => t.id === id)
  if (index === -1) return null

  const oldTransaction = transactions[index]
  if (oldTransaction.transfer) throw new Error('Undo the transfer first.')
  const uncategorizedItemId = getOrCreateUncategorizedItem()

  const updated: Transaction = {
    ...oldTransaction,
    itemId: uncategorizedItemId
  }

  transactions[index] = updated
  store.set('transactions', transactions)

  // Update spent amount in budget (recalculates allocations)
  updateBudgetSpent(oldTransaction.budgetMonth)

  return updated
}

// Helper to recalculate spent amounts in a budget
function updateBudgetSpent(month: string): void {
  const budgets = store.get('budgets')
  const transactions = store.get('transactions')
  const index = budgets.findIndex((b) => b.month === month)
  if (index === -1) return

  const monthTransactions = transactions.filter((t) => !t.transfer && t.budgetMonth === month)
  const budget = budgets[index]

  // Calculate spent for existing allocations
  const updatedAllocations = budget.allocations.map((allocation) => {
    const spent = monthTransactions
      .filter((t) => t.itemId === allocation.itemId)
      .reduce((sum, t) => sum + t.amount, 0)
    return { ...allocation, spent }
  })

  // Find items with transactions that don't have allocations yet
  const existingItemIds = new Set(budget.allocations.map((a) => a.itemId))
  const itemsWithSpending = new Set(monthTransactions.map((t) => t.itemId))

  for (const itemId of itemsWithSpending) {
    if (!existingItemIds.has(itemId)) {
      // Add a new allocation for this item with spent amount
      const spent = monthTransactions
        .filter((t) => t.itemId === itemId)
        .reduce((sum, t) => sum + t.amount, 0)
      updatedAllocations.push({
        itemId,
        planned: 0,
        spent,
        carryover: 0
      })
    }
  }

  budgets[index] = {
    ...budget,
    allocations: updatedAllocations,
    updatedAt: new Date().toISOString()
  }
  store.set('budgets', budgets)
}

// ============== Computed helpers ==============
function getUncategorizedItemIds(): Set<string> {
  const items = store.get('items')
  return new Set(
    items.filter((c) => c.name.toLowerCase().includes('uncategorized')).map((c) => c.id)
  )
}

export function getBudgetWithSpent(month: string): BudgetWithComputed | null {
  const budget = getBudgetByMonth(month)
  if (!budget) return null

  const transactions = getTransactionsByMonth(month)
  const items = store.get('items')
  const itemById = new Map(items.map((c) => [c.id, c]))
  const uncategorizedItemIds = getUncategorizedItemIds()

  const spentByItem: Record<string, number> = {}
  const totals = transactions.reduce(
    (acc, t) => {
      if (t.transfer) return acc
      // Dashboard outflows stay gross. Assigned credits reduce their category's spending.
      const outflow = Math.max(0, t.amount)
      acc.totalSpentAll += outflow
      if (!itemById.has(t.itemId) || uncategorizedItemIds.has(t.itemId) || !t.itemId) {
        acc.uncategorizedSpent += outflow
      } else {
        spentByItem[t.itemId] = (spentByItem[t.itemId] || 0) + t.amount
        acc.totalSpentCategorized += t.amount
      }
      return acc
    },
    { totalSpentAll: 0, totalSpentCategorized: 0, uncategorizedSpent: 0 }
  )

  const totalPlanned = budget.allocations.reduce((sum, a) => sum + a.planned, 0)
  const leftToBudget = budget.incomeTotal - totalPlanned

  const available: Record<string, number> = {}
  budget.allocations.forEach((a) => {
    const spent = spentByItem[a.itemId] || 0
    available[a.itemId] = a.planned + a.carryover - spent
  })

  return {
    ...budget,
    allocations: budget.allocations.map((a) => ({
      ...a,
      spent: spentByItem[a.itemId] || 0
    })),
    computed: {
      totalSpent: totals.totalSpentCategorized,
      totalSpentCategorized: totals.totalSpentCategorized,
      totalSpentAll: totals.totalSpentAll,
      uncategorizedSpent: totals.uncategorizedSpent,
      leftToBudget,
      available
    }
  }
}

// Get all budgets with computed spent values from transactions
export function getBudgetsWithSpent(): Budget[] {
  const budgets = getBudgets()
  const transactions = store.get('transactions')

  return budgets.map((budget) => {
    const monthTransactions = transactions.filter(
      (t) => !t.transfer && t.budgetMonth === budget.month
    )
    const spentByItem: Record<string, number> = {}
    monthTransactions.forEach((t) => {
      spentByItem[t.itemId] = (spentByItem[t.itemId] || 0) + t.amount
    })

    return {
      ...budget,
      allocations: budget.allocations.map((a) => ({
        ...a,
        spent: spentByItem[a.itemId] || 0
      }))
    }
  })
}

export function getPreviousMonth(month: string): string {
  const [year, monthNum] = month.split('-').map(Number)
  const date = new Date(year, monthNum - 2, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function getNextMonth(month: string): string {
  const [year, monthNum] = month.split('-').map(Number)
  const date = new Date(year, monthNum, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

// ============== CSV Import Helpers ==============
export interface ImportBudgetAllocation {
  month: string
  incomeTotal: number
  itemId: string
  name?: string
  planned: number
  spent: number
  carryover: number
}

export interface ImportResult {
  success: boolean
  imported: number
  skipped: number
  errors: string[]
}

// Import budgets from parsed CSV data
// If targetMonth is provided, all allocations will be imported to that month regardless of the CSV month
export function importBudgets(
  allocations: ImportBudgetAllocation[],
  targetMonth?: string,
  layouts: ParsedBudgetLayout[] = []
): ImportResult {
  const items = store.get('items')
  const itemIds = new Set(items.map((c) => c.id))
  const budgets = store.get('budgets')

  const errors: string[] = []
  let imported = 0
  let skipped = 0

  // Group allocations by month (or use target month for all)
  const allocationsByMonth = new Map<string, ImportBudgetAllocation[]>()
  for (const allocation of allocations) {
    // Validate item exists
    if (!itemIds.has(allocation.itemId)) {
      errors.push(`Unknown item ID: ${allocation.itemId} for month ${allocation.month}`)
      skipped++
      continue
    }

    // Use targetMonth if provided, otherwise use the month from CSV
    const monthKey = targetMonth || allocation.month
    const existing = allocationsByMonth.get(monthKey) || []
    existing.push({ ...allocation, month: monthKey })
    allocationsByMonth.set(monthKey, existing)
  }

  const sourceMonths = new Set([...allocations, ...layouts].map(({ month }) => month))
  const layoutsByMonth = new Map<string, ParsedBudgetLayout>()
  if (!targetMonth || sourceMonths.size === 1) {
    for (const layout of layouts) {
      const month = targetMonth || layout.month
      layoutsByMonth.set(month, layout)
      if (!allocationsByMonth.has(month)) allocationsByMonth.set(month, [])
    }
  }

  // Process each month's data
  for (const [month, monthAllocations] of allocationsByMonth) {
    const existingBudget = budgets.find((b) => b.month === month)
    const layout = layoutsByMonth.get(month)
    // Use the maximum incomeTotal from all allocations in this month (they should be consistent)
    const incomeTotal = Math.max(
      ...monthAllocations.map((a) => a.incomeTotal),
      layout?.incomeTotal ?? 0
    )

    const newAllocations: Allocation[] = Array.from(
      new Map(monthAllocations.map((allocation) => [allocation.itemId, allocation])).values()
    ).map((a) => ({
      itemId: a.itemId,
      ...(a.name && { name: a.name }),
      planned: a.planned,
      spent: a.spent,
      carryover: a.carryover
    }))

    if (existingBudget) {
      // Merge with existing budget - update allocations that exist, add new ones
      const existingAllocMap = new Map(existingBudget.allocations.map((a) => [a.itemId, a]))
      for (const newAlloc of newAllocations) {
        existingAllocMap.set(newAlloc.itemId, {
          ...existingAllocMap.get(newAlloc.itemId),
          ...newAlloc
        })
      }

      const mergedAllocations = Array.from(existingAllocMap.values())
      const totalPlanned = mergedAllocations.reduce((sum, a) => sum + a.planned, 0)

      const updatedBudget: Budget = {
        ...existingBudget,
        incomeTotal: incomeTotal > 0 ? incomeTotal : existingBudget.incomeTotal,
        allocations: mergedAllocations,
        isBalanced: (incomeTotal > 0 ? incomeTotal : existingBudget.incomeTotal) === totalPlanned,
        updatedAt: new Date().toISOString()
      }

      if (layout) {
        const incomingIds = new Set(newAllocations.map(({ itemId }) => itemId))
        const preserved = new Map(
          getBudgetCategories(existingBudget, items).map((category) => [
            category.id,
            { ...category, itemIds: category.itemIds.filter((id) => !incomingIds.has(id)) }
          ])
        )
        updatedBudget.categories = layout.categories.map((category) => {
          const previous = preserved.get(category.id)
          preserved.delete(category.id)
          return {
            ...category,
            itemIds: [
              ...category.itemIds.filter((id) => incomingIds.has(id)),
              ...(previous?.itemIds ?? [])
            ]
          }
        })
        updatedBudget.categories.push(
          ...Array.from(preserved.values()).filter(
            (category) =>
              category.itemIds.length > 0 ||
              existingBudget.categories?.some((previous) => previous.id === category.id)
          )
        )
        updatedBudget.categories = getBudgetCategories(updatedBudget, items)
      }

      const idx = budgets.findIndex((b) => b.month === month)
      budgets[idx] = updatedBudget
      imported += monthAllocations.length
    } else {
      const totalPlanned = newAllocations.reduce((sum, a) => sum + a.planned, 0)

      const newBudget: Budget = {
        id: uuidv4(),
        month,
        incomeTotal,
        incomeSources: [
          { id: uuidv4(), name: 'Primary Income', planned: incomeTotal, received: 0 }
        ],
        allocations: newAllocations,
        isBalanced: incomeTotal === totalPlanned,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
      if (layout) {
        newBudget.categories = layout.categories
        newBudget.categories = getBudgetCategories(newBudget, items)
      }

      budgets.push(newBudget)
      imported += monthAllocations.length
    }
  }

  store.set('budgets', budgets)

  return {
    success: errors.length === 0,
    imported,
    skipped,
    errors
  }
}

// Helper to get or create the "Uncategorized" item for transactions with unmatched items
function getOrCreateUncategorizedItem(): string {
  const items = store.get('items')
  const existing = items.find((c) => c.name === 'Uncategorized')
  if (existing) return existing.id

  const newItem: BudgetItem = {
    id: uuidv4(),
    name: 'Uncategorized',
    group: 'MISC',
    rolloverEnabled: false,
    sortOrder: items.length
  }
  store.set('items', [...items, newItem])
  return newItem.id
}

// Common item name aliases for better matching
const ITEM_ALIASES: Record<string, string[]> = {
  Groceries: ['Grocery', 'Groc', 'Food'],
  Transportation: ['Gas', 'Fuel', 'Car', 'Auto', 'Vehicle'],
  Housing: ['Rent', 'Mortgage', 'Home'],
  Utilities: ['Electric', 'Electricity', 'Water', 'Gas Bill', 'Internet', 'Phone'],
  Entertainment: ['Fun', 'Movies', 'Games'],
  'Dining Out': ['Restaurant', 'Eat Out', 'Food Out'],
  Savings: ['Save', 'Emergency Fund'],
  Debt: ['Loan', 'Credit Card', 'Payment'],
  Giving: ['Church', 'Charity', 'Donation'],
  Wants: ['Lifestyle', 'Personal'],
  Needs: ['Essentials', 'Necessities'],
  Miscellaneous: ['Misc', 'Other', 'Various', 'Sundry']
}

// Helper to find the best matching item, including aliases
function findMatchingItem(itemName: string, items: BudgetItem[]): string | null {
  const normalizedInput = itemName.toLowerCase().trim()

  // Exact match (case-insensitive)
  const exactMatch = items.find((c) => c.name.toLowerCase() === normalizedInput)
  if (exactMatch) return exactMatch.id

  // Check aliases
  for (const [canonical, aliases] of Object.entries(ITEM_ALIASES)) {
    if (aliases.some((alias) => alias.toLowerCase() === normalizedInput)) {
      const item = items.find((c) => c.name === canonical)
      if (item) return item.id
    }
  }

  // Fuzzy match: check if input contains item name or vice versa
  for (const item of items) {
    const normalizedItem = item.name.toLowerCase()
    if (normalizedInput.includes(normalizedItem) || normalizedItem.includes(normalizedInput)) {
      return item.id
    }
  }

  return null
}

// Import transactions from parsed CSV data
// If targetMonth is provided, all transactions will be imported to that month regardless of the CSV budgetMonth
export function importTransactions(
  transactions: Array<{
    budgetMonth: string
    itemName: string
    amount: number
    description: string
    date: string
    bankRef?: string
    merchant?: string
    paymentHint?: boolean
    accountId?: Transaction['accountId']
    card?: string
  }>,
  targetMonth?: string,
  choices?: (ImportChoice & {
    matchId?: string
    purpose?: Transaction['purpose']
    rememberPurpose?: boolean
  })[],
  paymentRefs: [string, string][] = []
): ImportResult {
  if (choices && choices.length !== transactions.length)
    throw new Error('Review the statement again.')
  const items = store.get('items')
  const uncategorizedItemId = getOrCreateUncategorizedItem()
  const existingTransactions = store.get('transactions')

  const errors: string[] = []
  let imported = 0
  let skipped = 0

  const newTransactions: Transaction[] = []
  const bankDecisions = getBankDecisions()
  let matched = false

  const learnedMappings = store.get('learnedMappings')
  const seen = duplicateIndex(existingTransactions)
  const itemIds = new Set(items.map((item) => item.id))
  for (const [index, tx] of transactions.entries()) {
    const choice = choices?.[index]

    if (choice?.matchId && tx.bankRef) {
      const target = existingTransactions.find((t) => t.id === choice.matchId)
      if (!target || target.bankRef) throw new Error('Match changed.')
      target.bankRef = tx.bankRef
      if (target.date.slice(0, 10) !== tx.date.slice(0, 10)) {
        bankDecisions[tx.bankRef] = {
          kind: 'resolved',
          status: 'posted',
          date: tx.date.slice(0, 10),
          amount: tx.amount
        }
      }
      matched = true
      continue
    }
    if ((choice && !choice.include) || (seen.has(tx) && !choice?.duplicate)) {
      skipped++
      continue
    }
    const itemId = choice
      ? choice.itemId || uncategorizedItemId
      : (findMatchingItem(tx.itemName, items) ?? uncategorizedItemId)
    if (!itemIds.has(itemId) && itemId !== uncategorizedItemId)
      throw new Error('Budget items changed. Review the statement again.')
    seen.add(tx)
    const newTx: Transaction = {
      id: uuidv4(),
      budgetMonth: targetMonth || tx.budgetMonth,
      itemId,
      amount: tx.amount,
      description: tx.description,
      date: tx.date,
      createdAt: new Date().toISOString(),
      bankRef: tx.bankRef,
      ...(choice?.purpose && tx.bankRef
        ? {
            purpose: choice.purpose,
            rememberPurpose: choice.rememberPurpose,
            ...(choice.purpose === 'transfer' ? { transfer: {} } : {})
          }
        : {}),
      merchant: tx.merchant,
      paymentHint: tx.paymentHint,
      accountId: tx.accountId,
      card: tx.card
    }

    if (choice?.remember && choice.itemId && tx.description.trim()) {
      learnItemMapping(
        tx.bankRef && tx.merchant ? tx.merchant : tx.description,
        itemId,
        learnedMappings,
        true
      )
    }
    newTransactions.push(newTx)
    imported++
  }

  // Link only newly imported rows. If either was skipped, abort before committing either side.
  for (const [outRef, inRef] of paymentRefs) {
    const out = newTransactions.find((t) => t.bankRef === outRef)
    const incoming = newTransactions.find((t) => t.bankRef === inRef)
    if (!out || !incoming || !canPair(out, incoming))
      throw new Error('Review both sides of the payment again.')
    out.transfer = { peerId: incoming.id }
    incoming.transfer = { peerId: out.id }
  }
  if (matched || newTransactions.length > 0) {
    for (const tx of [...existingTransactions, ...newTransactions]) {
      if (tx.bankRef && bankDecisions[tx.bankRef]?.kind === 'ignored')
        delete bankDecisions[tx.bankRef]
    }
    store.set({
      transactions: [...existingTransactions, ...newTransactions],
      learnedMappings,
      bankDecisions
    })

    // Update budget spent amounts for affected months
    const affectedMonths = new Set(newTransactions.map((tx) => tx.budgetMonth))
    for (const month of affectedMonths) {
      updateBudgetSpentForMonth(month)
    }
  }

  return {
    success: errors.length === 0,
    imported,
    skipped,
    errors
  }
}

// Helper to update budget spent amounts for a specific month
function updateBudgetSpentForMonth(month: string): void {
  const budgets = store.get('budgets')
  const transactions = store.get('transactions')
  const index = budgets.findIndex((b) => b.month === month)
  if (index === -1) return

  const monthTransactions = transactions.filter((t) => !t.transfer && t.budgetMonth === month)
  const budget = budgets[index]

  const updatedAllocations = budget.allocations.map((allocation) => {
    const spent = monthTransactions
      .filter((t) => t.itemId === allocation.itemId)
      .reduce((sum, t) => sum + t.amount, 0)
    return { ...allocation, spent }
  })

  budgets[index] = {
    ...budget,
    allocations: updatedAllocations,
    updatedAt: new Date().toISOString()
  }
  store.set('budgets', budgets)
}

// Learn item mapping from user correction
export function learnTransactionItem(transactionId: string, itemId: string): void {
  const transactions = store.get('transactions')
  const transaction = transactions.find((t) => t.id === transactionId)
  if (!transaction) return

  const items = store.get('items')
  const item = items.find((c) => c.id === itemId)
  if (!item) return

  // Update the transaction's item
  const updatedTransactions = transactions.map((t) =>
    t.id === transactionId ? { ...t, itemId } : t
  )
  store.set('transactions', updatedTransactions)

  // Learn the mapping
  let learnedMappings = store.get('learnedMappings')
  learnedMappings = learnItemMapping(transaction.description, itemId, learnedMappings)
  store.set('learnedMappings', learnedMappings)

  // Update budget spent amounts for affected months
  updateBudgetSpentForMonth(transaction.budgetMonth)
}

// Get learned category mappings
export function getLearnedMappings() {
  return store.get('learnedMappings')
}

// ============== Chat Sessions ==============
export function getChatSessions(): ChatSession[] {
  return store.get('chatSessions') || []
}

export function getCurrentSessionId(): string | null {
  return store.get('currentSessionId')
}

export function createChatSession(): ChatSession {
  const session: ChatSession = {
    id: uuidv4(),
    title: 'New Chat',
    messages: [],
    createdAt: new Date().toISOString(),
    lastUpdated: new Date().toISOString()
  }
  const sessions = store.get('chatSessions') || []
  sessions.push(session)
  store.set('chatSessions', sessions)
  store.set('currentSessionId', session.id)
  return session
}

export function getChatSession(sessionId: string): ChatSession | null {
  const sessions = store.get('chatSessions') || []
  return sessions.find((s) => s.id === sessionId) || null
}

export function setCurrentSession(sessionId: string): void {
  store.set('currentSessionId', sessionId)
}

export function saveChatMessage(sessionId: string, message: ChatMessage): void {
  const sessions = store.get('chatSessions') || []
  const sessionIndex = sessions.findIndex((s) => s.id === sessionId)

  if (sessionIndex === -1) return

  sessions[sessionIndex].messages.push(message)
  sessions[sessionIndex].lastUpdated = new Date().toISOString()

  // Update title from first user message if still "New Chat"
  if (sessions[sessionIndex].title === 'New Chat' && message.role === 'user') {
    // Clean up title: remove question words and limit length
    let title = message.content.trim()
    // Strip leading question words for cleaner titles
    const questionWords =
      /^(where|what|how|why|can|is|are|do|does|would|could|should|when|who|which)\s+/i
    title = title.replace(questionWords, '')
    // Capitalize first letter
    title = title.charAt(0).toUpperCase() + title.slice(1)
    // Limit to 35 characters
    title = title.slice(0, 35) + (title.length > 35 ? '...' : '')
    sessions[sessionIndex].title = title
  }

  store.set('chatSessions', sessions)
}

export function renameChatSession(sessionId: string, newTitle: string): void {
  const sessions = store.get('chatSessions') || []
  const sessionIndex = sessions.findIndex((s) => s.id === sessionId)

  if (sessionIndex === -1) return

  sessions[sessionIndex].title = newTitle
  sessions[sessionIndex].lastUpdated = new Date().toISOString()
  store.set('chatSessions', sessions)
}

export function deleteChatSession(sessionId: string): void {
  const sessions = store.get('chatSessions') || []
  const filtered = sessions.filter((s) => s.id !== sessionId)
  store.set('chatSessions', filtered)

  // If we deleted the current session, clear it
  if (store.get('currentSessionId') === sessionId) {
    store.set('currentSessionId', null)
  }
}

export function clearAllChatSessions(): void {
  store.set('chatSessions', [])
  store.set('currentSessionId', null)
}

// ============== CSV Import Profiles ==============
export function getCsvImportProfiles(): CsvImportProfile[] {
  return store.get('csvImportProfiles') || []
}

export function getCsvImportProfile(id: string): CsvImportProfile | null {
  const profiles = store.get('csvImportProfiles') || []
  return profiles.find((p) => p.id === id) || null
}

export function addCsvImportProfile(
  profile: Omit<CsvImportProfile, 'id' | 'createdAt' | 'updatedAt'>
): CsvImportProfile {
  const profiles = store.get('csvImportProfiles') || []
  const now = new Date().toISOString()
  const newProfile: CsvImportProfile = {
    ...profile,
    id: uuidv4(),
    createdAt: now,
    updatedAt: now
  }
  store.set('csvImportProfiles', [...profiles, newProfile])
  return newProfile
}

export function updateCsvImportProfile(
  id: string,
  updates: Partial<Omit<CsvImportProfile, 'id' | 'createdAt'>>
): CsvImportProfile | null {
  const profiles = store.get('csvImportProfiles') || []
  const index = profiles.findIndex((p) => p.id === id)
  if (index === -1) return null

  const updated: CsvImportProfile = {
    ...profiles[index],
    ...updates,
    updatedAt: new Date().toISOString()
  }
  profiles[index] = updated
  store.set('csvImportProfiles', profiles)
  return updated
}

export function deleteCsvImportProfile(id: string): boolean {
  const profiles = store.get('csvImportProfiles') || []
  const filtered = profiles.filter((p) => p.id !== id)
  if (filtered.length === profiles.length) return false
  store.set('csvImportProfiles', filtered)
  return true
}

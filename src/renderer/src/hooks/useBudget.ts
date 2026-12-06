import { useState, useEffect, useCallback, useLayoutEffect, useRef } from 'react'
import type {
  Budget,
  BudgetAllocationUpdate,
  BudgetWithComputed,
  BudgetItem,
  Transaction,
  Allocation,
  IncomeSource,
  LearnedItemMapping
} from '../../../shared/types'

export function useBudgetIndex() {
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setLoading(true)
    // Use getBudgetsWithSpent to get computed spent values from transactions
    const list = await window.api.getBudgetsWithSpent()
    setBudgets(list.sort((a, b) => b.month.localeCompare(a.month)))
    setLoading(false)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { budgets, loading, refresh }
}

// Get current month key
export function getCurrentMonthKey(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

// Hook to manage the current month state
export function useCurrentMonth() {
  const [currentMonth, setCurrentMonth] = useState(getCurrentMonthKey())

  const goToPreviousMonth = useCallback(async () => {
    const prev = await window.api.getPreviousMonth(currentMonth)
    setCurrentMonth(prev)
  }, [currentMonth])

  const goToNextMonth = useCallback(async () => {
    const next = await window.api.getNextMonth(currentMonth)
    setCurrentMonth(next)
  }, [currentMonth])

  return {
    currentMonth,
    setCurrentMonth,
    goToPreviousMonth,
    goToNextMonth
  }
}

// Hook to manage budget items
export function useItems() {
  const [items, setItems] = useState<BudgetItem[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    // Don't set loading=true during refresh to prevent scroll reset
    const itemList = await window.api.getItems()
    setItems(itemList)
    setLoading(false)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const addItem = useCallback(
    async (item: Omit<BudgetItem, 'id'>): Promise<BudgetItem> => {
      const createdItem = await window.api.addItem(item)
      await refresh()
      return createdItem
    },
    [refresh]
  )

  const deleteItem = useCallback(
    async (id: string) => {
      await window.api.deleteItem(id)
      await refresh()
    },
    [refresh]
  )

  const reorderItems = useCallback(
    async (itemIds: string[]) => {
      await window.api.reorderItems(itemIds)
      await refresh()
    },
    [refresh]
  )

  const updateItem = useCallback(
    async (id: string, updates: Partial<BudgetItem>) => {
      await window.api.updateItem(id, updates)
      await refresh()
    },
    [refresh]
  )

  return {
    items,
    loading,
    refresh,
    addItem,
    updateItem,
    deleteItem,
    reorderItems
  }
}

// Hook to manage budget for a specific month
export function useBudget(month: string) {
  const [result, setResult] = useState<{ month: string; budget: BudgetWithComputed | null }>()
  const activeMonth = useRef(month)
  const latestRequest = useRef(0)
  useLayoutEffect(() => {
    activeMonth.current = month
    latestRequest.current++
  }, [month])

  const refresh = useCallback(async () => {
    if (activeMonth.current !== month) return
    const request = ++latestRequest.current
    const budget = await window.api.getBudgetWithSpent(month)
    if (request === latestRequest.current) setResult({ month, budget })
  }, [month])

  useEffect(() => {
    refresh()
  }, [refresh])
  const loading = result?.month !== month
  const budget = loading ? null : result.budget

  const createBudget = useCallback(
    async (incomeTotal: number, copyFromMonth?: string) => {
      await window.api.createBudget(month, incomeTotal, copyFromMonth)
      await refresh()
    },
    [month, refresh]
  )

  const updateIncome = useCallback(
    async (incomeTotal: number) => {
      await window.api.updateBudget(month, { incomeTotal })
      await refresh()
    },
    [month, refresh]
  )

  const updateAllocation = useCallback(
    async (itemId: string, changes: BudgetAllocationUpdate) => {
      await window.api.updateBudgetAllocation(month, itemId, changes)
      await refresh()
    },
    [month, refresh]
  )

  const removeItemFromBudget = useCallback(
    async (itemId: string) => {
      await window.api.removeItemFromBudget(month, itemId)
      await refresh()
    },
    [month, refresh]
  )

  const updateAllocations = useCallback(
    async (allocations: Allocation[]) => {
      await window.api.updateBudget(month, { allocations })
      await refresh()
    },
    [month, refresh]
  )

  const updateIncomeSources = useCallback(
    async (incomeSources: IncomeSource[]) => {
      const newTotal = incomeSources.reduce((sum, s) => sum + s.planned, 0)
      await window.api.updateBudget(month, { incomeSources, incomeTotal: newTotal })
      await refresh()
    },
    [month, refresh]
  )

  return {
    budget,
    loading,
    refresh,
    createBudget,
    updateIncome,
    updateAllocation,
    updateAllocations,
    updateIncomeSources,
    removeItemFromBudget
  }
}

// Hook to manage transactions for a specific month
export function useTransactions(month: string) {
  const [result, setResult] = useState<{ month: string; transactions: Transaction[] }>()
  const activeMonth = useRef(month)
  const latestRequest = useRef(0)
  useLayoutEffect(() => {
    activeMonth.current = month
    latestRequest.current++
  }, [month])

  const refresh = useCallback(async () => {
    if (activeMonth.current !== month) return
    const request = ++latestRequest.current
    try {
      const txns = await window.api.getTransactions(month)
      if (request === latestRequest.current) {
        const transactions = txns.sort(
          (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        )
        setResult({ month, transactions })
      }
    } catch (err) {
      console.error('Failed to fetch transactions for month', month, err)
      if (request === latestRequest.current) setResult({ month, transactions: [] })
    }
  }, [month])

  useEffect(() => {
    refresh()
  }, [refresh])
  const loading = result?.month !== month
  const transactions = loading ? [] : result.transactions

  const addTransaction = useCallback(
    async (transaction: Omit<Transaction, 'id' | 'createdAt'>) => {
      try {
        await window.api.addTransaction(transaction)
        await refresh()
      } catch (err) {
        console.error('Failed to add transaction', err)
        throw err
      }
    },
    [refresh]
  )

  const updateTransaction = useCallback(
    async (id: string, updates: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => {
      try {
        await window.api.updateTransaction(id, updates)
        await refresh()
      } catch (err) {
        console.error('Failed to update transaction', id, err)
        throw err
      }
    },
    [refresh]
  )

  const deleteTransaction = useCallback(
    async (id: string) => {
      try {
        await window.api.deleteTransaction(id)
        await refresh()
      } catch (err) {
        console.error('Failed to delete transaction', id, err)
        throw err
      }
    },
    [refresh]
  )

  const unassignTransaction = useCallback(
    async (id: string) => {
      try {
        await window.api.unassignTransaction(id)
        await refresh()
      } catch (err) {
        console.error('Failed to unassign transaction', id, err)
        throw err
      }
    },
    [refresh]
  )

  return {
    transactions,
    loading,
    refresh,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    unassignTransaction
  }
}

// Hook for learned item mappings
export function useLearnedMappings() {
  const [learnedMappings, setLearnedMappings] = useState<LearnedItemMapping[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setLoading(true)
    const mappings = await window.api.getLearnedMappings()
    setLearnedMappings(mappings)
    setLoading(false)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { learnedMappings, loading, refresh }
}

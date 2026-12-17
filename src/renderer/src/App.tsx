import { useMemo, useState } from 'react'
import { Header } from '@/components/Header'
import { Navigation, ViewType } from '@/components/Navigation'
import { Dashboard } from '@/views/Dashboard'
import { BudgetView } from '@/views/BudgetViewNew'
import { TransactionsView } from '@/views/TransactionsView'
import { InsightsView } from '@/views/InsightsView'
import { SettingsView } from '@/views/SettingsView'
import {
  useCurrentMonth,
  useItems,
  useBudget,
  useTransactions,
  useBudgetIndex,
  getCurrentMonthKey
} from '@/hooks/useBudget'
import { BudgetManagerDialog } from '@/components/BudgetManagerDialog'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import type {
  BudgetAllocationUpdate,
  BudgetCategoryChange,
  IncomeSourceUpdate
} from '../../shared/types'
import { TransactionDialog } from '@/components/TransactionDialog'
import { getBudgetCategories, getBudgetDisplayItems } from '../../shared/budgetCategories'

const VIEW_TITLES: Record<ViewType, string> = {
  dashboard: 'Dashboard',
  budget: 'Budget plan',
  transactions: 'Transactions',
  insights: 'AI Coach',
  settings: 'Settings'
}

function App(): React.JSX.Element {
  const [expense, setExpense] = useState<{ itemId?: string }>()
  const requestExpense = (itemId?: string) => setExpense({ itemId })
  const [focusItem, setFocusItem] = useState<{ month: string; id: string }>()
  const [groupPreferences, setGroupPreferences] = useState<Record<string, Record<string, boolean>>>(
    {}
  )
  const [reviewMonth, setReviewMonth] = useState<string>()
  const [currentView, setCurrentView] = useState<ViewType>('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [showBudgetManager, setShowBudgetManager] = useState(false)
  const { currentMonth, setCurrentMonth, goToPreviousMonth, goToNextMonth } = useCurrentMonth()
  const { items, loading: itemsLoading, refresh: refreshItems, updateItem } = useItems()
  const { budgets, loading: budgetsLoading, refresh: refreshBudgets } = useBudgetIndex()
  const {
    budget,
    loading: budgetLoading,
    refresh: refreshBudget,
    createBudget,
    updateAllocation,
    updateIncomeSources
  } = useBudget(currentMonth)
  const uncategorizedId = items.find((item) => item.name === 'Uncategorized')?.id
  const monthItems = useMemo(() => getBudgetDisplayItems(budget, items), [budget, items])
  const {
    transactions,
    refresh: refreshTransactions,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    unassignTransaction
  } = useTransactions(currentMonth)

  const expenseItems = useMemo(() => {
    if (!budget) return monthItems
    const active = new Set(
      getBudgetCategories(budget, monthItems)
        .filter((category) => !category.archived)
        .flatMap((category) => category.itemIds)
    )
    return monthItems.filter((item) => active.has(item.id) || item.id === uncategorizedId)
  }, [budget, monthItems, uncategorizedId])

  // Refresh budget when transactions change
  const handleAddTransaction = async (transaction: Parameters<typeof addTransaction>[0]) => {
    await addTransaction(transaction)
    await refreshBudget()
    await refreshBudgets() // Keep insights in sync
  }

  const handleUpdateTransaction = async (
    id: string,
    updates: Parameters<typeof updateTransaction>[1]
  ) => {
    await updateTransaction(id, updates)
    await refreshBudget()
    await refreshBudgets() // Keep insights in sync
  }

  const handleDeleteTransaction = async (id: string) => {
    await deleteTransaction(id)
    await refreshBudget()
    await refreshBudgets() // Keep insights in sync
  }

  const handleUnassignTransaction = async (id: string) => {
    await unassignTransaction(id)
    await refreshBudget()
    await refreshBudgets() // Keep insights in sync
  }

  const handleAddBudgetItem = async (categoryId: string, name: string) => {
    await window.api.addItemToBudget(currentMonth, categoryId, name)
    await refreshItems()
    await refreshBudget()
    await refreshBudgets()
  }

  const handleChangeBudgetCategory = async (change: BudgetCategoryChange) => {
    await window.api.changeBudgetCategory(currentMonth, change)
    await refreshBudget()
    await refreshBudgets()
  }

  const handleRemoveItemFromBudget = async (itemId: string) => {
    await window.api.removeItemFromBudget(currentMonth, itemId)
    await refreshBudget()
    await refreshBudgets() // Keep insights in sync
  }

  // Wrap budget update functions to also refresh the budgets index for Insights
  const handleUpdateIncomeSources = async (
    incomeSources: Parameters<typeof updateIncomeSources>[0]
  ) => {
    await updateIncomeSources(incomeSources)
    await refreshBudgets() // Keep insights in sync
  }

  const handleUpdateAllocation = async (itemId: string, changes: BudgetAllocationUpdate) => {
    await updateAllocation(itemId, changes)
    await refreshBudgets() // Keep insights in sync
  }

  const handleUpdateIncomeSource = async (sourceId: string, changes: IncomeSourceUpdate) => {
    await window.api.updateBudgetIncomeSource(currentMonth, sourceId, changes)
    await refreshBudget()
    await refreshBudgets()
  }

  const handleSelectMonth = (month: string) => {
    setCurrentMonth(month)
  }

  const handleCreateBudgetForMonth = async (
    month: string,
    incomeTotal: number,
    copyFromMonth?: string
  ) => {
    if (month === currentMonth) {
      await createBudget(incomeTotal, copyFromMonth)
    } else {
      await window.api.createBudget(month, incomeTotal, copyFromMonth)
      setCurrentMonth(month)
    }
    await refreshBudgets()
  }

  const handleDeleteBudget = async (month: string) => {
    await window.api.deleteBudget(month)
    await refreshBudgets()

    if (month === currentMonth) {
      const next = await window.api.getBudgets()
      const fallback = next.sort((a, b) => b.month.localeCompare(a.month))[0]
      if (fallback) {
        setCurrentMonth(fallback.month)
      } else {
        setCurrentMonth(getCurrentMonthKey())
      }
    }
    // Refresh current budget view in case deleted budget was affecting it
    await refreshBudget()
  }

  return (
    <div className="app-shell min-h-screen text-foreground selection:bg-primary/20">
      <div className="flex h-screen overflow-hidden">
        <Navigation
          currentView={currentView}
          onViewChange={(view) => {
            setReviewMonth(undefined)
            setFocusItem(undefined)
            setCurrentView(view)
          }}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
          onOpenBudgets={() => setShowBudgetManager(true)}
        />

        <ErrorBoundary>
          <div className="relative flex min-w-0 flex-1 flex-col">
            {currentView !== 'insights' && (
              <Header
                title={VIEW_TITLES[currentView]}
                currentMonth={currentMonth}
                savedMonths={budgets.map(({ month }) => month)}
                onSelectMonth={handleSelectMonth}
                onPreviousMonth={goToPreviousMonth}
                onNextMonth={goToNextMonth}
                onOpenBudgets={() => setShowBudgetManager(true)}
                showMonthNav={currentView !== 'settings'}
              />
            )}

            <main className="min-h-0 flex-1 overflow-hidden pb-16 md:pb-0">
              {currentView === 'budget' ? (
                <BudgetView
                  initialGroups={groupPreferences[currentMonth]}
                  onGroupToggle={(id, open) => {
                    setGroupPreferences((previous) => ({
                      ...previous,
                      [currentMonth]: { ...previous[currentMonth], [id]: open }
                    }))
                  }}
                  focusItem={focusItem?.month === currentMonth ? focusItem.id : undefined}
                  key={currentMonth}
                  budget={budget}
                  uncategorizedId={uncategorizedId}
                  items={monthItems}
                  transactions={transactions.filter((tx) => !tx.transfer)}
                  loading={budgetLoading}
                  currentMonth={currentMonth}
                  budgets={budgets}
                  creationLoading={budgetsLoading || itemsLoading}
                  onCreateBudget={handleCreateBudgetForMonth}
                  onUpdateAllocation={handleUpdateAllocation}
                  onUpdateIncomeSources={handleUpdateIncomeSources}
                  onUpdateIncomeSource={handleUpdateIncomeSource}
                  onAddItem={handleAddBudgetItem}
                  onUpdateItem={updateItem}
                  onRemoveFromBudget={handleRemoveItemFromBudget}
                  onChangeCategory={handleChangeBudgetCategory}
                  onRequestExpense={requestExpense}
                  onUpdateTransaction={handleUpdateTransaction}
                  onDeleteTransaction={handleUnassignTransaction}
                />
              ) : currentView === 'insights' ? (
                <InsightsView
                  budgets={budgets}
                  items={items}
                  onNavigateToSettings={() => setCurrentView('settings')}
                />
              ) : (
                <div className="container mx-auto h-full max-w-7xl space-y-8 overflow-y-auto p-4 md:p-8">
                  {currentView === 'dashboard' && (
                    <Dashboard
                      key={currentMonth}
                      budgets={budgets}
                      onReviewItem={(id) => {
                        setFocusItem({ month: currentMonth, id })
                        setCurrentView('budget')
                      }}
                      onReviewTransactions={() => {
                        setReviewMonth(currentMonth)
                        setCurrentView('transactions')
                      }}
                      onTransactions={() => {
                        setReviewMonth(undefined)
                        setCurrentView('transactions')
                      }}
                      budget={budget}
                      items={monthItems}
                      transactions={transactions.filter((tx) => !tx.transfer)}
                      loading={budgetLoading}
                      currentMonth={currentMonth}
                      hasAnyBudgets={budgetsLoading ? null : budgets.length > 0}
                      onNavigateToBudget={() => {
                        setFocusItem(undefined)
                        setCurrentView('budget')
                      }}
                      onRequestExpense={requestExpense}
                    />
                  )}
                  {currentView === 'transactions' && (
                    <TransactionsView
                      budgets={budgets}
                      onImportRefresh={async () => {
                        await Promise.all([
                          refreshItems(),
                          refreshTransactions(),
                          refreshBudget(),
                          refreshBudgets()
                        ])
                      }}
                      key={currentMonth}
                      onPaymentChange={async () => {
                        await Promise.all([
                          refreshTransactions(),
                          refreshBudget(),
                          refreshBudgets()
                        ])
                      }}
                      reviewOutsidePlan={currentMonth === reviewMonth}
                      budget={budget}
                      uncategorizedId={uncategorizedId}
                      transactions={transactions}
                      items={monthItems}
                      currentMonth={currentMonth}
                      onRequestExpense={requestExpense}
                      onUpdateTransaction={handleUpdateTransaction}
                      onDeleteTransaction={handleDeleteTransaction}
                    />
                  )}
                  {currentView === 'settings' && (
                    <SettingsView
                      onRefreshBudgets={refreshBudgets}
                      onRefreshBudget={refreshBudget}
                      onRefreshTransactions={refreshTransactions}
                    />
                  )}
                </div>
              )}
            </main>
          </div>
        </ErrorBoundary>
      </div>

      {expense && (
        <TransactionDialog
          key={currentMonth}
          items={expenseItems}
          defaultItemId={expense.itemId}
          currentMonth={currentMonth}
          onClose={() => setExpense(undefined)}
          onSave={handleAddTransaction}
        />
      )}
      <BudgetManagerDialog
        open={showBudgetManager}
        onOpenChange={setShowBudgetManager}
        budgets={budgets}
        items={items}
        loading={budgetsLoading}
        itemsLoading={itemsLoading}
        currentMonth={currentMonth}
        onSelectMonth={handleSelectMonth}
        onCreate={handleCreateBudgetForMonth}
        onDelete={handleDeleteBudget}
      />
    </div>
  )
}

export default App

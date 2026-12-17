import { outsidePlan } from '@/lib/spendingReview'
import { categoryIcon } from '@/lib/categoryIcons'
import { useState } from 'react'
import {
  ArrowUpRight,
  ChartPie,
  PiggyBank,
  CircleAlert,
  CircleCheck,
  ChevronDown,
  Info,
  ArrowDownWideNarrow,
  Layers,
  Plus,
  TrendingUp,
  TrendingDown,
  Wallet,
  Receipt,
  Calendar,
  ArrowRight
} from 'lucide-react'
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem
} from '@/components/ui/select'
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from '@/components/ui/tooltip'
import { SpendingHistory } from './SpendingHistory'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

import { cn, getMonthKey, formatCurrency, formatMonth, parseMonthKey } from '@/lib/utils'
import { AddTransactionDialog } from '@/components/AddTransactionDialog'
import type { Budget, BudgetWithComputed, BudgetItem, Transaction } from '../../../shared/types'
import {
  getBudgetCategories,
  getBudgetItemColor,
  getCategoriesByItem
} from '../../../shared/budgetCategories'

const accents = [
  {
    Icon: Wallet,
    tint: 'bg-emerald-500/[0.06]',
    ink: 'text-emerald-700 [.dark_&]:text-emerald-300'
  },
  {
    Icon: ArrowUpRight,
    tint: 'bg-orange-500/[0.06]',
    ink: 'text-orange-700 [.dark_&]:text-orange-300'
  },
  { Icon: ChartPie, tint: 'bg-sky-500/[0.06]', ink: 'text-sky-700 [.dark_&]:text-sky-300' },
  {
    Icon: PiggyBank,
    tint: 'bg-violet-500/[0.06]',
    ink: 'text-violet-700 [.dark_&]:text-violet-300'
  }
]
// Display tolerance only. All balances and spending totals retain their cents.
const alertThreshold = 1
function needsAlert(balance: number) {
  return balance <= -alertThreshold
}
const warning = 'text-rose-700 [.dark_&]:text-rose-300'
function percentage(value: number, limit: number) {
  if (limit <= 0) return 'No plan'
  const rate = (100 * value) / limit
  if (rate > 0 && rate < 1) return '<1% used'
  if (rate > 99 && rate < 100) return '>99% used'
  if (rate > 100 && rate < 101) return '>100% used'
  return Math.round(rate) + '% used'
}
interface DashboardProps {
  budgets: Budget[]
  onReviewItem: (id: string) => void
  onReviewTransactions: () => void
  onTransactions: () => void
  budget: BudgetWithComputed | null
  items: BudgetItem[]
  transactions: Transaction[]
  loading: boolean
  currentMonth: string
  hasAnyBudgets: boolean | null
  onNavigateToBudget: () => void
  onAddTransaction: (transaction: Omit<Transaction, 'id' | 'createdAt'>) => Promise<void>
}

export function Dashboard({
  budgets,
  onReviewItem,
  onReviewTransactions,
  onTransactions,
  budget,
  items,
  transactions,
  loading,
  currentMonth,
  hasAnyBudgets,
  onNavigateToBudget,
  onAddTransaction
}: DashboardProps): React.JSX.Element {
  const [showAddTransaction, setShowAddTransaction] = useState(false)

  if (loading || hasAnyBudgets === null) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    )
  }

  // No budget - show appropriate empty state
  if (!budget) {
    // First-time user: no budgets at all
    if (!hasAnyBudgets) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
          <div className="relative">
            <div className="absolute -inset-4 bg-primary/20 rounded-full blur-xl animate-pulse" />
            <div className="relative bg-background p-6 rounded-full border shadow-sm">
              <Wallet className="h-12 w-12 text-primary" />
            </div>
          </div>

          <div className="text-center space-y-3 max-w-lg">
            <h1 className="text-4xl font-semibold tracking-[-0.025em]">Welcome to Budgit</h1>
            <p className="text-lg text-muted-foreground">
              Take control of your finances with zero-based budgeting. Give every dollar a job and
              watch your savings grow.
            </p>
          </div>

          <Card className="w-full max-w-md border-muted/60 shadow-lg">
            <CardHeader className="text-center pb-2">
              <CardTitle className="text-xl">Start Your Journey</CardTitle>
              <CardDescription>
                Get started by creating your first budget for{' '}
                <span className="font-medium text-foreground">
                  {formatMonth(parseMonthKey(currentMonth))}
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4">
              <Button
                size="lg"
                className="w-full text-base h-12 shadow-md hover:shadow-lg transition-all"
                onClick={onNavigateToBudget}
              >
                Go to Budget
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-center max-w-3xl w-full pt-8">
            <div className="space-y-2">
              <div className="mx-auto w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-primary" />
              </div>
              <h3 className="font-semibold">Track Income</h3>
              <p className="text-sm text-muted-foreground">
                Log all your income sources in one place.
              </p>
            </div>
            <div className="space-y-2">
              <div className="mx-auto w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <TrendingDown className="h-5 w-5 text-primary" />
              </div>
              <h3 className="font-semibold">Manage Expenses</h3>
              <p className="text-sm text-muted-foreground">
                Categorize and track every penny you spend.
              </p>
            </div>
            <div className="space-y-2">
              <div className="mx-auto w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <Wallet className="h-5 w-5 text-primary" />
              </div>
              <h3 className="font-semibold">Zero-Based</h3>
              <p className="text-sm text-muted-foreground">
                Assign every dollar a specific purpose.
              </p>
            </div>
          </div>
        </div>
      )
    }

    // Returning user: has budgets, but none for this month
    return (
      <div className="mx-auto max-w-4xl space-y-5 pt-8 animate-in fade-in duration-500">
        <Card className="relative overflow-hidden border-primary/20 bg-gradient-to-br from-card via-card to-primary/10">
          <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-primary/10 blur-2xl" />
          <CardContent className="relative grid gap-8 p-8 sm:p-10 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
                <Calendar className="h-6 w-6" />
              </div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                A fresh month
              </p>
              <h1 className="mt-2 text-[2rem] font-semibold leading-tight tracking-[-0.025em] sm:text-4xl">
                Plan {formatMonth(parseMonthKey(currentMonth))}
              </h1>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">
                Start from last month or build a new plan, confirm your income, and give every
                dollar a purpose.
              </p>
            </div>
            <Button size="lg" onClick={onNavigateToBudget} className="h-12 px-6">
              Set up this budget
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </CardContent>
        </Card>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ['01', 'Choose a starting point', 'Copy a previous plan or begin from scratch.'],
            ['02', 'Confirm monthly income', 'Add the money you expect to receive.'],
            ['03', 'Assign every dollar', 'Build a plan you can follow all month.']
          ].map(([step, title, description]) => (
            <div key={step} className="rounded-2xl border bg-card/60 p-5">
              <span className="text-xs font-bold tracking-widest text-primary">{step}</span>
              <p className="mt-2 text-sm font-semibold">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
            </div>
          ))}
        </div>
      </div>
    )
  }

  const categories = getBudgetCategories(budget, items)
  const categoriesByItem = getCategoriesByItem(categories)
  const allocations = new Map(budget.allocations.map((a) => [a.itemId, a]))
  const groups = categories
    .map((category) => {
      const rows = category.itemIds
        .map((id) => {
          const a = allocations.get(id)!
          const limit = a.planned + a.carryover
          return {
            id,
            name: items.find((i) => i.id === id)?.name,
            limit,
            spent: a.spent,
            left: cents(limit - a.spent)
          }
        })
        .filter((r) => r.limit || r.spent)
      return {
        ...category,
        rows,
        limit: rows.reduce((n, r) => n + r.limit, 0),
        spent: rows.reduce((n, r) => n + r.spent, 0)
      }
    })
    .filter((g) => g.rows.length)

  const { totalSpentAll: spent, leftToBudget } = budget.computed
  const uncategorizedId = items.find((item) => item.name === 'Uncategorized')?.id
  const unmatched = transactions.filter((tx) => outsidePlan(tx, categoriesByItem, uncategorizedId))
  const unlinked = cents(unmatched.reduce((sum, tx) => sum + tx.amount, 0))
  const limit = budget.allocations.reduce((n, a) => n + a.planned, 0)
  const carryover = budget.allocations.reduce((n, a) => n + a.carryover, 0)
  const left = cents(limit - spent)
  const assign = cents(leftToBudget)
  const received = budget.incomeSources?.reduce((n, i) => n + i.received, 0)
  const over = groups
    .flatMap((g) => g.rows)
    .filter((r) => needsAlert(r.left))
    .sort((a, b) => a.left - b.left)
  const recentTransactions = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6)
  const savings = groups.find((g) => g.name.trim().toLowerCase() === 'savings')
  const stats = [
    [
      'Planned income',
      budget.incomeTotal,
      budget.incomeSources?.length ? formatCurrency(received) + ' received' : 'No income sources'
    ],
    [
      'Total spent',
      spent,
      unlinked
        ? formatCurrency(cents(spent - unlinked)) + ' linked to budget items'
        : 'Includes all recorded outflows'
    ],
    [
      needsAlert(left) ? 'Over plan' : left < 0 ? 'Above plan by' : 'Remaining Budget',
      Math.abs(left),
      unlinked
        ? 'Includes ' + formatCurrency(unlinked) + ' awaiting review.'
        : left < 0
          ? 'Recorded spending exceeds this month’s assignments.'
          : 'Assigned this month minus recorded spending.'
    ],
    savings
      ? ([
          'Savings planned',
          savings.rows.reduce((sum, row) => sum + allocations.get(row.id)!.planned, 0),
          'Assigned this month'
        ] as const)
      : (['Monthly plan', limit, 'Assigned this month'] as const)
  ] as const
  const now = new Date()
  const today = getMonthKey(now)
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const remainingDays = days - now.getDate()
  const timeLabel =
    currentMonth === today
      ? remainingDays === 0
        ? 'Last day of the month'
        : remainingDays === 1
          ? '1 day left'
          : remainingDays + ' days left'
      : currentMonth < today
        ? 'Month complete'
        : 'Upcoming month'
  const used = limit > 0 ? Math.min(100, (100 * spent) / limit) : spent > 0 ? 100 : 0
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Monthly overview
          </p>
          <h1 className="mt-1 text-[2rem] font-semibold leading-tight tracking-[-0.025em]">
            {formatMonth(parseMonthKey(currentMonth))}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Track spending against your monthly plan.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onNavigateToBudget}>
            Review budget
          </Button>
          <Button onClick={() => setShowAddTransaction(true)}>
            <Plus className="h-4 w-4" />
            Add expense
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 min-[1150px]:grid-cols-4">
        {stats.map(([title, value, note], index) => {
          const { Icon, ink, tint } = accents[index]
          return (
            <Card key={title} className="overflow-hidden bg-card">
              <div className={cn('h-full p-4', tint)}>
                <div className="flex items-center gap-2 text-sm font-medium">
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-xl bg-current/10',
                      ink
                    )}
                  >
                    <Icon className="size-[18px]" />
                  </span>
                  {title}
                </div>
                <p
                  className={cn(
                    'mt-3 mb-1 text-[clamp(1.25rem,1.95vw,1.75rem)] font-semibold tracking-tight tabular-nums wrap-anywhere',
                    title === 'Over plan' && warning
                  )}
                >
                  {formatCurrency(value)}
                </p>
                <p className="text-xs leading-5 text-muted-foreground">{note}</p>
              </div>
            </Card>
          )
        })}
      </div>
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">
            Monthly budget{' '}
            <span className={cn('ml-2 text-sm', needsAlert(left) ? warning : accents[0].ink)}>
              {percentage(spent, limit)}
            </span>
          </h2>
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <Calendar className="size-4" />
            {timeLabel}
          </span>
        </div>
        <div className="relative h-2.5 rounded-full bg-muted">
          <div
            className={cn(
              'h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500',
              needsAlert(left) ? 'bg-rose-500' : 'bg-primary'
            )}
            style={{ width: used + '%' }}
          />
          {currentMonth === today && (
            <span
              aria-hidden
              className="absolute -top-1 h-[18px] w-0.5 rounded-full bg-foreground ring-2 ring-card"
              style={{ left: (now.getDate() / days) * 100 + '%' }}
            />
          )}
        </div>
        <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
          <span>
            <strong className="font-medium text-foreground">{formatCurrency(spent)}</strong> spent
            of {formatCurrency(limit)} assigned
          </span>
          {currentMonth === today && (
            <span className="flex items-center gap-2">
              <span className="h-3 w-0.5 bg-foreground" />
              Today · Day {now.getDate()} of {days}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-3 text-sm">
          {assign !== 0 && (
            <button
              className="flex items-center gap-1.5 hover:underline"
              onClick={onNavigateToBudget}
            >
              <CircleAlert className="size-4 text-amber-600 [.dark_&]:text-amber-300" />
              {formatCurrency(Math.abs(assign))}{' '}
              {assign > 0 ? 'left to assign' : 'assigned above income'}
            </button>
          )}
          {unlinked > 0 && (
            <button
              className="flex items-center gap-1.5 text-left hover:underline"
              onClick={onReviewTransactions}
            >
              <ArrowUpRight className="size-4 shrink-0" />
              <span>
                Review {unmatched.length} {unmatched.length === 1 ? 'outflow' : 'outflows'} outside
                the plan · {formatCurrency(unlinked)}
              </span>
            </button>
          )}
          {!over.length && !unlinked && !assign && !needsAlert(left) && (
            <button className="flex items-center gap-2" onClick={onNavigateToBudget}>
              <CircleCheck className="size-4 text-primary" />
              {limit ? 'All income assigned' : 'Start assigning your monthly income'}
            </button>
          )}
          {!over.length && !unlinked && needsAlert(left) && (
            <button onClick={onNavigateToBudget}>Review monthly assignments →</button>
          )}
          {over.length > 0 && (
            <details className="group grow open:basis-full">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 hover:underline">
                <CircleAlert className={cn('size-4', warning)} />
                {over.length} {over.length === 1 ? 'item' : 'items'} over budget{' '}
                <ChevronDown className="size-4 group-open:rotate-180" />
              </summary>
              <div className="mt-3 max-h-56 divide-y overflow-y-auto rounded-xl bg-muted/50 px-3 tabular-nums">
                {over.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => onReviewItem(r.id)}
                    className="flex w-full flex-wrap items-center gap-x-4 py-2 text-left hover:text-primary"
                  >
                    <span className="flex-1 font-medium">{r.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatCurrency(r.spent)} of {formatCurrency(r.limit)}
                    </span>
                    <span className={cn('min-w-24 text-right', warning)}>
                      {formatCurrency(-r.left)} over
                    </span>
                    <ArrowRight className="size-3.5" />
                  </button>
                ))}
              </div>
            </details>
          )}
        </div>
      </Card>
      <div className="grid items-start gap-5 min-[1150px]:grid-cols-2">
        <CategoryPanel
          groups={groups}
          carryover={carryover}
          onReviewItem={onReviewItem}
          onNavigateToBudget={onNavigateToBudget}
        />
        <SpendingHistory
          budgets={budgets}
          budget={budget}
          transactions={transactions}
          limit={limit}
        />
      </div>
      {/* Recent Transactions */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg">Recent Transactions</CardTitle>
            <Button variant="link" className="px-0" onClick={onTransactions}>
              View all transactions <ArrowRight />
            </Button>
          </div>
          <Button
            size="sm"
            onClick={() => setShowAddTransaction(true)}
            className="w-full sm:w-auto"
          >
            <Plus className="h-4 w-4 mr-1" />
            Add
          </Button>
        </CardHeader>
        <CardContent>
          {recentTransactions.length === 0 ? (
            <div className="text-center py-8">
              <Receipt className="h-8 w-8 mx-auto mb-2 text-muted-foreground opacity-50" />
              <p className="text-muted-foreground text-sm">No transactions yet</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => setShowAddTransaction(true)}
              >
                Add your first transaction
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {recentTransactions.map((txn) => {
                const item = items.find((i) => i.id === txn.itemId)
                return (
                  <div
                    key={txn.id}
                    className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
                      style={{
                        backgroundColor: item
                          ? `${getBudgetItemColor(item, categoriesByItem)}20`
                          : 'hsl(var(--muted))'
                      }}
                    >
                      <Receipt
                        className="h-4 w-4"
                        style={{
                          color: item ? getBudgetItemColor(item, categoriesByItem) : undefined
                        }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">
                        {txn.description || item?.name || 'Transaction'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item?.name} •{' '}
                        {new Date(txn.date.slice(0, 10) + 'T12:00:00').toLocaleDateString(
                          undefined,
                          {
                            month: 'short',
                            day: 'numeric'
                          }
                        )}
                      </p>
                    </div>
                    <span
                      className={`font-semibold text-sm tabular-nums flex-shrink-0 ${
                        txn.amount >= 0 ? 'text-red-600' : 'text-green-600'
                      }`}
                    >
                      {txn.amount >= 0 ? '-' : '+'}
                      {formatCurrency(Math.abs(txn.amount))}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <AddTransactionDialog
        open={showAddTransaction}
        onOpenChange={setShowAddTransaction}
        items={items}
        currentMonth={currentMonth}
        onAddTransaction={onAddTransaction}
      />
    </div>
  )
}
function cents(amount: number): number {
  return Math.round(amount * 100) / 100
}
function Balance({ amount }: { amount: number }) {
  return (
    <span className={cn('text-xs', needsAlert(amount) ? warning : 'text-muted-foreground')}>
      {amount === 0
        ? 'Fully used'
        : formatCurrency(Math.abs(amount)) + (amount < 0 ? ' over plan' : ' left')}
    </span>
  )
}

type SpendingGroup = {
  icon?: string
  id: string
  name: string
  color: string
  limit: number
  spent: number
  rows: { id: string; name?: string; spent: number; left: number }[]
}

function usage(group: SpendingGroup) {
  return group.limit > 0 ? group.spent / group.limit : group.spent > 0 ? Infinity : 0
}

function CategoryPanel({
  groups,
  carryover,
  onReviewItem,
  onNavigateToBudget
}: Pick<DashboardProps, 'onReviewItem' | 'onNavigateToBudget'> & {
  groups: SpendingGroup[]
  carryover: number
}) {
  const [sort, setSort] = useState('spent')
  const sorted = [...groups]
  if (sort === 'spent') sorted.sort((a, b) => b.spent - a.spent)
  if (sort === 'limit') sorted.sort((a, b) => usage(b) - usage(a) || b.spent - a.spent)
  const balances = groups.map((g) => cents(g.limit - g.spent))
  const over = balances.filter(needsAlert).length
  const minor = balances.filter((value) => value < 0 && !needsAlert(value)).length
  const help =
    'Category balances include ' +
    formatCurrency(carryover) +
    ' in carryover, separate from this month’s budget. Select a category to see its items. Alerts start at ' +
    formatCurrency(alertThreshold) +
    ' over budget.'
  return (
    <Card className="min-w-0">
      <CardHeader className="gap-3 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <CardTitle className="text-lg">Spending by category</CardTitle>
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    className="grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={help}
                  >
                    <Info className="size-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-64 leading-relaxed">{help}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          {groups.length > 1 && (
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger
                aria-label="Sort categories"
                className="h-8 w-auto gap-2 rounded-lg bg-muted/40 px-2 text-xs"
              >
                <ArrowDownWideNarrow className="size-3.5" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="spent">Highest spending</SelectItem>
                <SelectItem value="limit">Closest to limit</SelectItem>
                <SelectItem value="budget">Budget order</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
        {groups.length > 0 && (
          <div className="flex flex-wrap gap-4 text-xs font-medium">
            <span className={cn('flex items-center gap-1.5', accents[0].ink)}>
              <CircleCheck className="size-3.5" />
              {groups.length - over - minor} within budget
            </span>
            <span
              className={cn('flex items-center gap-1.5', over ? warning : 'text-muted-foreground')}
            >
              <CircleAlert className="size-3.5" />
              {over} over budget
            </span>
            {minor > 0 && (
              <span className="text-muted-foreground">
                {minor} over by less than {formatCurrency(alertThreshold)}
              </span>
            )}
          </div>
        )}
      </CardHeader>
      <CardContent className="pb-3">
        {!groups.length && (
          <div className="rounded-xl bg-muted/50 p-5 text-center text-sm">
            <Layers className="mx-auto mb-2 size-6 text-muted-foreground" />
            <p>Assign money to see your category breakdown.</p>
            <Button variant="link" onClick={onNavigateToBudget}>
              Open budget <ArrowRight />
            </Button>
          </div>
        )}
        <div className="border-t divide-y">
          {sorted.map((g) => {
            const { Icon } = categoryIcon(g)
            const left = cents(g.limit - g.spent)
            const tint = 'color-mix(in srgb, ' + g.color + ' 16%, transparent)'
            return (
              <details key={g.id} className="category-breakdown group py-1">
                <summary className="-mx-3 flex cursor-pointer list-none items-start gap-3 rounded-xl px-3 py-3.5 transition-colors hover:bg-muted/50 focus-visible:outline-primary">
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-2xl"
                    style={{
                      backgroundColor: tint,
                      color: 'color-mix(in srgb, ' + g.color + ' 65%, hsl(var(--foreground)))'
                    }}
                  >
                    <Icon className="size-5" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1 tabular-nums">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm">
                      <span className="flex min-w-0 items-center gap-1.5 font-semibold">
                        <span className="wrap-anywhere">{g.name}</span>
                        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground motion-safe:transition-transform group-open:rotate-180" />
                      </span>
                      <span className="ml-auto text-right font-semibold">
                        {formatCurrency(g.spent)}{' '}
                        <span className="text-xs font-normal text-muted-foreground">
                          of {formatCurrency(g.limit)}
                        </span>
                      </span>
                    </span>
                    <span
                      className="mt-2.5 mb-2 block h-2 overflow-hidden rounded-full"
                      style={{ backgroundColor: tint }}
                    >
                      <span
                        className="block h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500"
                        style={{
                          backgroundColor: g.color,
                          width: Math.min(1, usage(g)) * 100 + '%'
                        }}
                      />
                    </span>
                    <span className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium">
                      <span className="text-muted-foreground">
                        {g.spent === 0 ? 'No spending yet' : percentage(g.spent, g.limit)}
                      </span>
                      <span
                        className={cn(
                          'flex items-center gap-1',
                          needsAlert(left) && 'rounded-md bg-rose-500/10 px-1.5 py-0.5'
                        )}
                      >
                        {needsAlert(left) && <CircleAlert className={cn('size-3.5', warning)} />}
                        <Balance amount={left} />
                      </span>
                    </span>
                  </span>
                </summary>
                <div className="mb-2 divide-y rounded-xl bg-muted/60 px-3 shadow-inner">
                  {g.rows.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => onReviewItem(r.id)}
                      className="flex w-full items-center gap-2 py-3 text-left text-sm transition-colors hover:text-primary"
                    >
                      <span className="min-w-0 flex-1 wrap-anywhere font-medium">
                        {r.name}
                        <span className="block text-xs font-normal text-muted-foreground">
                          {formatCurrency(r.spent)} spent
                        </span>
                      </span>
                      <Balance amount={r.left} />
                      <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              </details>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

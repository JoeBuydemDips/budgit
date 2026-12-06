import { useId, useState } from 'react'
import { Copy, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { formatCurrency, formatMonth, parseMonthKey } from '@/lib/utils'
import { getBudgetCopyItems } from '../../../shared/budgetCopy'
import type { Budget, BudgetItem } from '../../../shared/types'

interface BudgetCreationFormProps {
  initialMonth: string
  chooseMonth?: boolean
  budgets: Budget[]
  items: BudgetItem[]
  loading: boolean
  onCreate: (month: string, incomeTotal: number, copyFromMonth?: string) => Promise<void>
}

export function BudgetCreationForm({
  initialMonth,
  chooseMonth,
  budgets,
  items,
  loading,
  onCreate
}: BudgetCreationFormProps) {
  const id = useId()
  const [month, setMonth] = useState(initialMonth)
  const [copyFrom, setCopyFrom] = useState('scratch')
  const [income, setIncome] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  const existingBudget = budgets.some((budget) => budget.month === month)
  const source = budgets.find((budget) => budget.month === copyFrom && budget.month !== month)
  const missingSource = copyFrom !== 'scratch' && !source
  const copyItems = source ? getBudgetCopyItems(source, items) : []
  const planned = copyItems.reduce((total, { allocation }) => total + allocation.planned, 0)
  const incomeTotal = Number(income)
  const otherIncome =
    source?.incomeSources?.slice(1).reduce((sum, item) => sum + item.planned, 0) ?? 0
  const minimumIncome = Math.round(otherIncome * 100) / 100
  const belowMinimum = income.trim() !== '' && incomeTotal < minimumIncome
  const validIncome = /^\d+(\.\d{0,2})?$|^\.\d{1,2}$/.test(income) && Number.isFinite(incomeTotal)
  const canCreate =
    month &&
    validIncome &&
    !belowMinimum &&
    !existingBudget &&
    !missingSource &&
    !loading &&
    !creating
  const ActionIcon = source ? Copy : Plus
  const status = existingBudget
    ? 'A budget already exists for this month.'
    : missingSource
      ? 'Choose an available source budget.'
      : belowMinimum
        ? `Enter at least ${formatCurrency(minimumIncome)} to cover the other copied income sources.`
        : error

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!canCreate) return

        setCreating(true)
        setError('')
        try {
          await onCreate(month, incomeTotal, source?.month)
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not create the budget. Try again.')
        } finally {
          setCreating(false)
        }
      }}
    >
      {chooseMonth && (
        <div className="space-y-2">
          <Label htmlFor={`${id}-month`}>New budget month</Label>
          <Input
            id={`${id}-month`}
            type="month"
            value={month}
            disabled={creating}
            onChange={(event) => {
              setMonth(event.target.value)
              setError('')
            }}
          />
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor={`${id}-source`}>Copy from</Label>
        <Select
          value={copyFrom}
          disabled={creating || loading}
          onValueChange={(value) => {
            const selected = budgets.find((budget) => budget.month === value)
            setCopyFrom(value)
            setIncome(selected ? String(Math.round(selected.incomeTotal * 100) / 100) : '')
            setError('')
          }}
        >
          <SelectTrigger id={`${id}-source`} className="w-full">
            <SelectValue>
              {loading ? 'Loading budgets…' : missingSource ? 'Choose a source' : undefined}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="scratch">Start from scratch</SelectItem>
            {budgets
              .filter((budget) => budget.month !== month)
              .map((budget) => (
                <SelectItem key={budget.id} value={budget.month}>
                  {formatMonth(parseMonthKey(budget.month))}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      </div>

      {source && !loading ? (
        <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-sm">
          <p className="font-medium">Copy preview</p>
          <p>
            {copyItems.length} {copyItems.length === 1 ? 'item' : 'items'} ·{' '}
            {formatCurrency(planned)} planned
          </p>
          {copyItems.length > 0 && (
            <details>
              <summary className="cursor-pointer text-muted-foreground">View items</summary>
              <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto pr-1">
                {copyItems.map(({ item, allocation, category }) => (
                  <li key={item.id} className="flex justify-between gap-3">
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: category.color }}
                      />
                      <span className="break-words">{allocation.name ?? item.name}</span>
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatCurrency(allocation.planned)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="text-muted-foreground">
            Active categories, item order, and income sources copy over. Spending and received
            income start at zero.
            {copyItems.some(({ item }) => item.rolloverEnabled) &&
              ' Unspent amounts carry over for items with rollover enabled.'}
          </p>
        </div>
      ) : (
        !loading &&
        !missingSource && (
          <p className="text-sm text-muted-foreground">
            Start with an empty budget and add items as needed.
          </p>
        )
      )}

      <div className="space-y-2">
        <Label htmlFor={`${id}-income`}>Planned income</Label>
        <div className="relative">
          <span
            aria-hidden="true"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          >
            $
          </span>
          <Input
            id={`${id}-income`}
            inputMode="decimal"
            placeholder="0.00"
            className="pl-7"
            value={income}
            disabled={creating}
            aria-invalid={belowMinimum || (income !== '' && !validIncome)}
            onChange={(event) => {
              setIncome(event.target.value)
              setError('')
            }}
          />
        </div>
        {income !== '' && !validIncome && (
          <p className="text-sm text-destructive">Enter an amount with up to two decimal places.</p>
        )}
      </div>

      {status && (
        <p role="status" className="text-sm text-destructive">
          {status}
        </p>
      )}
      <Button className="w-full" type="submit" disabled={!canCreate}>
        <ActionIcon className="h-4 w-4" />
        {creating ? 'Creating…' : source ? 'Copy budget' : 'Create budget'}
      </Button>
    </form>
  )
}

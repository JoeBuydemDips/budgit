import { AccountSelect } from './AccountSelect'
import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import type { BudgetItem, Transaction, LearnedItemMapping } from '../../../shared/types'
import { Zap } from 'lucide-react'
import { formatMonth, parseMonthKey } from '@/lib/utils'
import { localDay, parseQuickExpense } from '../../../shared/transactionEntry'
import { getItemSuggestions, inferItemFromDescription } from '../../../shared/categoryInference'

interface TransactionDialogProps {
  onClose: () => void
  items: BudgetItem[]
  currentMonth: string
  defaultItemId?: string
  transaction?: Transaction
  onSave: (data: Omit<Transaction, 'id' | 'createdAt'>) => Promise<void>
}

export function TransactionDialog({
  onClose,
  items,
  currentMonth,
  defaultItemId,
  transaction,
  onSave
}: TransactionDialogProps) {
  const [accountId, setAccountId] = useState(transaction?.accountId)
  const [amount, setAmount] = useState(transaction ? String(Math.abs(transaction.amount)) : '')
  const [chosenItem, setChosenItem] = useState(transaction?.itemId ?? defaultItemId)
  const [description, setDescription] = useState(transaction?.description ?? '')
  const [date, setDate] = useState(() => {
    const today = localDay(new Date())
    return (
      transaction?.date.slice(0, 10) ??
      (today.startsWith(currentMonth) ? today : currentMonth + '-01')
    )
  })
  const [saving, setSaving] = useState(false)
  const [quick, setQuick] = useState('')
  const [error, setError] = useState('')
  const [learned, setLearned] = useState<LearnedItemMapping[]>([])
  const [credit, setCredit] = useState((transaction?.amount ?? 0) < 0)
  useEffect(() => {
    if (!transaction)
      void window.api
        .getLearnedMappings()
        .then(setLearned)
        .catch(() => setLearned([]))
  }, [transaction])

  const suggestions =
    !transaction && description.trim() ? getItemSuggestions(description, items, learned) : []
  const [quickFilled, setQuickFilled] = useState(false)
  const itemId =
    chosenItem ?? (quickFilled ? inferItemFromDescription(description, items, learned) : null) ?? ''

  function fillQuick() {
    const parsed = parseQuickExpense(quick, currentMonth)
    if (!parsed) {
      setError('Enter one amount, for example Walmart $85.42 yesterday.')
      return
    }
    setError('')
    setAmount(parsed.amount.toFixed(2))
    setDescription(parsed.description)
    setDate(parsed.date)
    setQuickFilled(true)
  }
  const valid =
    /^\d+(?:\.\d{1,2})?$/.test(amount) &&
    Number(amount) > 0 &&
    Number.isSafeInteger(Math.round(Number(amount) * 100)) &&
    date &&
    items.some((item) => item.id === itemId)

  const handleSave = async () => {
    if (!valid || saving) return
    setSaving(true)
    try {
      await onSave({
        amount: Number(amount) * (credit ? -1 : 1),
        itemId,
        description,
        date,
        accountId,
        budgetMonth: currentMonth
      })
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save the transaction.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{transaction ? 'Edit transaction' : 'Add expense'}</DialogTitle>
          <DialogDescription>
            Review the details for {formatMonth(parseMonthKey(currentMonth))}.
          </DialogDescription>
        </DialogHeader>

        {!transaction && (
          <div className="space-y-2 rounded-xl bg-primary/5 p-3">
            <Label htmlFor="quick" className="flex items-center gap-1">
              <Zap className="size-4 text-primary" />
              Quick entry
            </Label>
            <div className="flex gap-2">
              <Input
                id="quick"
                autoFocus
                placeholder="Walmart $85.42 yesterday"
                value={quick}
                onChange={(e) => setQuick(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    fillQuick()
                  }
                }}
              />
              <Button variant="secondary" onClick={fillQuick}>
                Fill details
              </Button>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-rose-600">
            {error}
          </p>
        )}
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="amount">Amount</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                $
              </span>
              <Input
                id="amount"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                className="pl-7"
                value={amount}
                onChange={(e) => {
                  const val = e.target.value
                  setAmount(val)
                }}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="item">Budget item</Label>
            <Select value={itemId} onValueChange={setChosenItem}>
              <SelectTrigger id="item" className="w-full">
                <SelectValue placeholder="Select an item" />
              </SelectTrigger>
              <SelectContent>
                {items.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {suggestions
              .filter((id) => id !== itemId)
              .map((id) => (
                <Button key={id} size="sm" variant="outline" onClick={() => setChosenItem(id)}>
                  Use {items.find((item) => item.id === id)?.name}
                </Button>
              ))}
          </div>

          <div className="space-y-2">
            <AccountSelect value={accountId} onChange={setAccountId} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description (optional)</Label>
            <Input
              id="description"
              placeholder="What was this expense for?"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value)
                setQuickFilled(false)
                if (quickFilled && itemId) setChosenItem(itemId)
              }}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="date">Date</Label>
            <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            {date && !date.startsWith(currentMonth) && (
              <p className="text-xs text-amber-700 [.dark_&]:text-amber-300">
                This date falls outside the selected budget. Saving assigns it to {currentMonth}.
              </p>
            )}
            {transaction && (
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={credit}
                  onChange={(e) => setCredit(e.target.checked)}
                />
                Credit or refund
              </label>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!valid || saving} onClick={handleSave}>
            {saving ? 'Saving...' : transaction ? 'Save changes' : 'Add expense'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

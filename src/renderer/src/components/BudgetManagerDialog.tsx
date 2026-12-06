import { useState } from 'react'
import { CalendarClock, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { BudgetCreationForm } from '@/components/BudgetCreationForm'
import { Separator } from '@/components/ui/separator'
import { cn, formatCurrency, formatMonth, parseMonthKey } from '@/lib/utils'
import type { Budget, BudgetItem } from '../../../shared/types'

interface BudgetManagerDialogProps {
  open: boolean
  budgets: Budget[]
  items: BudgetItem[]
  loading: boolean
  itemsLoading: boolean
  currentMonth: string
  onOpenChange: (open: boolean) => void
  onSelectMonth: (month: string) => void
  onCreate: (month: string, incomeTotal: number, copyFromMonth?: string) => Promise<void>
  onDelete: (month: string) => Promise<void>
}

export function BudgetManagerDialog({
  open,
  budgets,
  items,
  loading,
  itemsLoading,
  currentMonth,
  onOpenChange,
  onSelectMonth,
  onCreate,
  onDelete
}: BudgetManagerDialogProps) {
  const [deleting, setDeleting] = useState<string | null>(null)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-primary" />
            Budget Manager
          </DialogTitle>
          <DialogDescription>Switch months, copy budgets, or start fresh.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 md:grid-cols-[1.1fr_1fr]">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Active Month</p>
                <p className="text-xl font-semibold">{formatMonth(parseMonthKey(currentMonth))}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onSelectMonth(currentMonth)
                  onOpenChange(false)
                }}
              >
                Open
              </Button>
            </div>

            <Separator />

            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Create or copy a budget</h3>
              {open && (
                <BudgetCreationForm
                  initialMonth={currentMonth}
                  chooseMonth
                  budgets={budgets}
                  items={items}
                  loading={loading || itemsLoading}
                  onCreate={async (month, incomeTotal, copyFromMonth) => {
                    await onCreate(month, incomeTotal, copyFromMonth)
                    onOpenChange(false)
                  }}
                />
              )}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Your Budgets</h3>
              <span className="text-xs text-muted-foreground">
                {loading ? 'Loading…' : `${budgets.length} saved`}
              </span>
            </div>
            <div className="max-h-[420px] overflow-y-auto rounded-lg border">
              {budgets.length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground">
                  No budgets yet. Create your first one.
                </div>
              ) : (
                <div className="divide-y">
                  {budgets.map((budget) => {
                    const isActive = budget.month === currentMonth
                    return (
                      <div
                        key={budget.id}
                        className={cn(
                          'flex items-center justify-between gap-3 p-4',
                          isActive && 'bg-muted/60'
                        )}
                      >
                        <div className="space-y-1">
                          <p className="font-medium leading-none">
                            {formatMonth(parseMonthKey(budget.month))}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Income {formatCurrency(budget.incomeTotal)}
                            {budget.isBalanced ? ' • Balanced' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant={isActive ? 'secondary' : 'outline'}
                            onClick={() => {
                              onSelectMonth(budget.month)
                              onOpenChange(false)
                            }}
                          >
                            Open
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-9 w-9 text-destructive"
                            aria-label={`Delete ${formatMonth(parseMonthKey(budget.month))} budget`}
                            onClick={() => setDeleting(budget.month)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            {deleting && (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                <div className="flex items-center justify-between">
                  <span>
                    Delete {formatMonth(parseMonthKey(deleting))}? This removes its transactions.
                  </span>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setDeleting(null)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={async () => {
                        await onDelete(deleting)
                        setDeleting(null)
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

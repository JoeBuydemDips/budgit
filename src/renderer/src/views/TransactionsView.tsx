import { purposeLabels } from '../../../shared/bankReview'
import { BankSync } from '@/components/BankSync'
import { accountLabels } from '../../../shared/types'
import { AddExpenseButton } from '@/components/AddExpenseButton'
import { TransactionDialog } from '@/components/TransactionDialog'
import { CsvImportWizard } from '@/components/CsvImportWizard'
import { Upload } from 'lucide-react'
import { PaymentReview } from '@/components/PaymentReview'
import { needsPaymentReview } from '../../../shared/cardPayments'
import { ArrowLeftRight } from 'lucide-react'
import { outsidePlan } from '@/lib/spendingReview'
import { useEffect, useState } from 'react'
import {
  Pencil,
  Trash2,
  Search,
  Receipt,
  CheckSquare,
  CalendarRange,
  RotateCcw
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Separator } from '@/components/ui/separator'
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
import { cn, formatCurrency, formatMonth, parseMonthKey } from '@/lib/utils'
import {
  getBudgetCategories,
  getBudgetItemColor,
  getCategoriesByItem
} from '../../../shared/budgetCategories'
import type { Budget, BudgetItem, Transaction } from '../../../shared/types'

interface TransactionsViewProps {
  budgets: Budget[]
  onImportRefresh: () => Promise<void>
  onPaymentChange: () => Promise<void>
  reviewOutsidePlan?: boolean
  budget: Budget | null
  uncategorizedId?: string
  transactions: Transaction[]
  items: BudgetItem[]
  currentMonth: string
  onRequestExpense: (itemId?: string) => void
  onUpdateTransaction: (
    id: string,
    updates: Partial<Omit<Transaction, 'id' | 'createdAt'>>
  ) => Promise<void>
  onDeleteTransaction: (id: string) => Promise<void>
}

export function TransactionsView({
  budgets,
  onImportRefresh,
  onPaymentChange,
  reviewOutsidePlan,
  budget,
  uncategorizedId,
  transactions,
  items,
  currentMonth,
  onRequestExpense,
  onUpdateTransaction,
  onDeleteTransaction
}: TransactionsViewProps) {
  const [review, setReview] = useState<Transaction | null>(null)
  const candidates = transactions.filter(needsPaymentReview)
  const [importOpen, setImportOpen] = useState(false)
  const [droppedFile, setDroppedFile] = useState<File>()
  const [feedback, setFeedback] = useState('')
  const [dragging, setDragging] = useState(false)

  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null)
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null)
  const [filterItem, setFilterItem] = useState<string>('all')
  const categories = getBudgetCategories(budget, items)
  const categoriesByItem = getCategoriesByItem(categories)
  const initialCategory = reviewOutsidePlan ? 'outside-plan' : 'all'
  const [filterCategory, setFilterCategory] = useState(initialCategory)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedTransactions, setSelectedTransactions] = useState<string[]>([])
  const [showBulkMapDialog, setShowBulkMapDialog] = useState(false)
  const [bulkMapItem, setBulkMapItem] = useState<string>('')
  const [showBulkDeleteDialog, setShowBulkDeleteDialog] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)

  const uncategorizedCount = uncategorizedId
    ? transactions.filter(
        (transaction) => !transaction.transfer && transaction.itemId === uncategorizedId
      ).length
    : 0

  useEffect(() => {
    setFilterItem('all')
    setFilterCategory(initialCategory)
    setStartDate('')
    setEndDate('')
    setSearchQuery('')
    setSelectedTransactions([])
  }, [currentMonth, initialCategory])

  const handleSelectAll = () => {
    setSelectedTransactions(filteredTransactions.filter((t) => !t.transfer).map((t) => t.id))
  }

  const handleClearSelection = () => {
    setSelectedTransactions([])
  }

  const handleToggleSelect = (id: string) => {
    setSelectedTransactions((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    )
  }

  const handleBulkMap = async () => {
    if (!bulkMapItem || selectedTransactions.length === 0) return
    for (const id of selectedTransactions) {
      await onUpdateTransaction(id, { itemId: bulkMapItem })
    }
    setSelectedTransactions([])
    setShowBulkMapDialog(false)
    setBulkMapItem('')
  }

  const handleBulkDelete = async () => {
    if (selectedTransactions.length === 0) return
    setBulkDeleting(true)
    for (const id of selectedTransactions) {
      await onDeleteTransaction(id)
    }
    setSelectedTransactions([])
    setShowBulkDeleteDialog(false)
    setBulkDeleting(false)
  }

  // Filter transactions
  const filteredTransactions = transactions.filter((txn) => {
    const item = items.find((candidate) => candidate.id === txn.itemId)
    const transactionDate = txn.date.split('T')[0]

    if (filterItem !== 'all' && txn.itemId !== filterItem) return false
    if (filterCategory === 'transfers') {
      if (!txn.transfer) return false
    } else if (filterCategory === 'payments') {
      if (!needsPaymentReview(txn)) return false
    } else if (filterCategory === 'outside-plan') {
      if (!outsidePlan(txn, categoriesByItem, uncategorizedId)) return false
    } else if (
      filterCategory !== 'all' &&
      (txn.transfer || (categoriesByItem.get(txn.itemId)?.id ?? item?.group) !== filterCategory)
    )
      return false
    if (startDate && transactionDate < startDate) return false
    if (endDate && transactionDate > endDate) return false
    if (searchQuery) {
      const searchLower = searchQuery.toLowerCase()
      return (
        txn.description.toLowerCase().includes(searchLower) ||
        txn.merchant?.toLowerCase().includes(searchLower) ||
        (txn.accountId && accountLabels[txn.accountId].toLowerCase().includes(searchLower)) ||
        (item?.name || 'Uncategorized').toLowerCase().includes(searchLower)
      )
    }
    return true
  })

  // Group transactions by date, sorted newest first
  // Sort transactions by date (newest first)
  const sorted = [...filteredTransactions].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  )

  const groups = sorted.reduce(
    (acc, txn) => {
      const dateKey = txn.date.split('T')[0] // Use ISO date as key for proper sorting
      if (!acc[dateKey]) {
        acc[dateKey] = []
      }
      acc[dateKey].push(txn)
      return acc
    },
    {} as Record<string, Transaction[]>
  )

  // Sort groups by date (newest first) and return as array
  const groupedTransactions = Object.entries(groups)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([dateKey, txns]) => ({
      dateKey,
      dateLabel: new Date(dateKey + 'T12:00:00').toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric'
      }),
      transactions: txns,
      total: txns.reduce((sum, t) => sum + (t.transfer ? 0 : t.amount), 0)
    }))

  const totalSpent = filteredTransactions.reduce((sum, t) => sum + (t.transfer ? 0 : t.amount), 0)
  const hasActiveFilters =
    searchQuery !== '' ||
    filterItem !== 'all' ||
    filterCategory !== 'all' ||
    startDate !== '' ||
    endDate !== ''

  const clearFilters = () => {
    setSearchQuery('')
    setFilterItem('all')
    setFilterCategory('all')
    setStartDate('')
    setEndDate('')
  }

  return (
    <div
      className={cn(
        'space-y-6 max-w-5xl mx-auto min-h-[70vh] rounded-xl',
        dragging && 'ring-2 ring-primary ring-offset-4'
      )}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        if (importOpen) return
        const files = e.dataTransfer.files
        if (files.length !== 1 || !files[0].name.toLowerCase().endsWith('.csv')) {
          setFeedback('Drop one CSV statement at a time.')
          return
        }
        setDroppedFile(files[0])
        setImportOpen(true)
      }}
    >
      <CsvImportWizard
        open={importOpen}
        droppedFile={droppedFile}
        onOpenChange={(value) => {
          setImportOpen(value)
          if (!value) setDroppedFile(undefined)
        }}
        budgets={budgets}
        onRefresh={async () => {
          clearFilters()
          setSelectedTransactions([])
          await onImportRefresh()
        }}
        onImportComplete={(result) => {
          if (result.success)
            setFeedback(
              'Imported ' +
                result.imported +
                ' · Skipped ' +
                (result.skipped + (result.skippedPayments ?? 0)) +
                ' across the selected months.'
            )
        }}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Transactions</h1>
          <p className="text-muted-foreground">{formatMonth(parseMonthKey(currentMonth))}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Upload /> Import CSV
          </Button>
          <AddExpenseButton onRequestExpense={onRequestExpense} />
        </div>
      </div>

      <BankSync month={currentMonth} count={transactions.length} onRefresh={onImportRefresh} />
      <div
        className="flex items-center justify-between rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground"
        role="status"
      >
        <span>
          {dragging
            ? 'Release to review your CSV'
            : feedback || 'Drop a bank or card CSV here to review it before importing.'}
        </span>
        {feedback && (
          <Button size="sm" variant="ghost" onClick={() => setFeedback('')}>
            Dismiss
          </Button>
        )}
      </div>
      {review && (
        <PaymentReview
          row={review}
          close={() => setReview(null)}
          refresh={async () => {
            setSelectedTransactions([])
            await onPaymentChange()
          }}
        />
      )}
      {candidates.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-primary/5 p-4">
          <ArrowLeftRight className="size-5 text-primary" />
          <div className="flex-1">
            <p className="font-medium">
              {candidates.length} possible card {candidates.length === 1 ? 'payment' : 'payments'}
            </p>
            <p className="text-xs text-muted-foreground">
              Confirm transfers to keep card payments out of your spending.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              clearFilters()
              setSelectedTransactions([])
              setFilterCategory('payments')
            }}
          >
            Review payments
          </Button>
        </div>
      )}
      {transactions.length > 0 && (
        <>
          {/* Filters */}
          <Card>
            <CardContent className="pt-6">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search transactions..."
                      className="pl-10"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                </div>
                <Select value={filterCategory} onValueChange={setFilterCategory}>
                  <SelectTrigger aria-label="Filter by category">
                    <SelectValue placeholder="All categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All categories</SelectItem>
                    <SelectItem value="payments">Possible payments</SelectItem>
                    <SelectItem value="transfers">Transfers</SelectItem>
                    <SelectItem value="outside-plan">Outside the plan</SelectItem>
                    {categories.map(({ id, name }) => (
                      <SelectItem key={id} value={id}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={filterItem} onValueChange={setFilterItem}>
                  <SelectTrigger>
                    <SelectValue placeholder="All items" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All items</SelectItem>
                    {items.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="relative">
                  <CalendarRange className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="date"
                    aria-label="Transactions from date"
                    className="pl-10"
                    value={startDate}
                    max={endDate || undefined}
                    onChange={(event) => setStartDate(event.target.value)}
                  />
                </div>
                <div className="relative">
                  <CalendarRange className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="date"
                    aria-label="Transactions through date"
                    className="pl-10"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(event) => setEndDate(event.target.value)}
                  />
                </div>
                <div className="flex items-center gap-3 sm:col-span-2">
                  <span className="text-xs text-muted-foreground">
                    {startDate || endDate ? 'Custom date range active' : 'Any date this month'}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto"
                    onClick={clearFilters}
                    disabled={!hasActiveFilters}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Clear filters
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Summary */}
          <div className="flex items-center justify-between px-2 sm:px-6">
            <span className="text-sm text-muted-foreground">
              {filteredTransactions.length} transaction
              {filteredTransactions.length !== 1 ? 's' : ''}
            </span>
            <span className="text-sm font-medium">
              Net outflow excluding transfers:{' '}
              <span
                className={cn(
                  'tabular-nums',
                  totalSpent > 0 && 'text-red-600',
                  totalSpent < 0 && 'text-green-600'
                )}
              >
                {formatCurrency(totalSpent)}
              </span>
            </span>
          </div>
        </>
      )}

      {(selectedTransactions.length > 0 || uncategorizedCount > 0) && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-wrap items-center gap-2">
              {selectedTransactions.length > 0 && (
                <>
                  <span className="text-sm text-muted-foreground">
                    {selectedTransactions.length} selected
                  </span>
                  <Button variant="outline" size="sm" onClick={handleSelectAll}>
                    Select All
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleClearSelection}>
                    Clear
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setShowBulkMapDialog(true)}
                    disabled={!bulkMapItem && selectedTransactions.length === 0}
                  >
                    <CheckSquare className="h-4 w-4 mr-2" />
                    Bulk Assign Item
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setShowBulkDeleteDialog(true)}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete Selected
                  </Button>
                </>
              )}
              {uncategorizedId && uncategorizedCount > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setFilterItem(uncategorizedId)}
                >
                  Show Uncategorized ({uncategorizedCount})
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Transaction List */}
      {groupedTransactions.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-20 text-center">
            <div className="flex flex-col items-center gap-3">
              <div className="rounded-full bg-muted p-4">
                <Receipt className="h-8 w-8 text-muted-foreground" />
              </div>
              <div>
                <p className="font-medium">No transactions found</p>
                <p className="text-sm text-muted-foreground">
                  {hasActiveFilters
                    ? 'Try adjusting your filters'
                    : 'Drop a CSV here or use the buttons above to get started.'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {groupedTransactions.map((group) => (
            <Card key={group.dateKey}>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">{group.dateLabel}</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="space-y-0">
                  {group.transactions.map((txn, index) => {
                    const item = items.find((i) => i.id === txn.itemId)
                    return (
                      <div key={txn.id}>
                        {index > 0 && <Separator className="my-2" />}
                        <div className="flex items-center gap-4 py-2 group">
                          <Checkbox
                            disabled={!!txn.transfer}
                            checked={selectedTransactions.includes(txn.id)}
                            onCheckedChange={() => handleToggleSelect(txn.id)}
                            className="mt-0.5"
                          />
                          {/* Description & Item */}
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate" title={txn.description}>
                              {txn.merchant || txn.description || 'Transaction'}
                            </p>
                            {txn.accountId && (
                              <p className="text-xs text-muted-foreground">
                                {accountLabels[txn.accountId]}
                              </p>
                            )}
                            {txn.transfer ? (
                              <Badge variant="secondary">
                                {txn.purpose === 'transfer'
                                  ? 'Own-account transfer'
                                  : txn.transfer.peerId
                                    ? 'Card payment · Linked'
                                    : 'Card payment · Transfer'}
                              </Badge>
                            ) : (
                              <Badge
                                variant="secondary"
                                className="mt-1 text-xs font-normal"
                                style={{
                                  backgroundColor:
                                    item && item.id !== uncategorizedId
                                      ? `${getBudgetItemColor(item, categoriesByItem)}20`
                                      : undefined,
                                  color:
                                    item && item.id !== uncategorizedId
                                      ? getBudgetItemColor(item, categoriesByItem)
                                      : undefined
                                }}
                              >
                                {txn.purpose
                                  ? purposeLabels[txn.purpose] +
                                    (item && item.id !== uncategorizedId ? ' · ' + item.name : '')
                                  : item?.name || 'Uncategorized'}
                              </Badge>
                            )}
                          </div>

                          {/* Amount */}
                          <div className="text-right">
                            <p
                              className={`font-semibold tabular-nums ${
                                txn.transfer
                                  ? 'text-muted-foreground'
                                  : txn.amount >= 0
                                    ? 'text-red-600'
                                    : 'text-green-600'
                              }`}
                            >
                              {txn.amount >= 0 ? '-' : '+'}
                              {formatCurrency(Math.abs(txn.amount))}
                            </p>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-1">
                            {(!txn.purpose || txn.transfer) && (
                              <Button
                                variant={needsPaymentReview(txn) ? 'outline' : 'ghost'}
                                size="sm"
                                title={
                                  txn.purpose === 'transfer'
                                    ? 'Review transfer'
                                    : 'Review card payment'
                                }
                                aria-label={
                                  (txn.purpose === 'transfer'
                                    ? 'Review transfer for '
                                    : 'Review card payment for ') + txn.description
                                }
                                onClick={() => setReview(txn)}
                              >
                                <ArrowLeftRight />
                                {needsPaymentReview(txn)
                                  ? 'Review'
                                  : txn.transfer
                                    ? 'Transfer'
                                    : ''}
                              </Button>
                            )}
                            {!txn.transfer && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => setEditingTransaction(txn)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50"
                                  onClick={() => setDeleteConfirm(txn.id)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Bulk Map Dialog */}
      <Dialog open={showBulkMapDialog} onOpenChange={setShowBulkMapDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bulk Assign Item</DialogTitle>
            <DialogDescription>
              Assign an item to {selectedTransactions.length} selected transaction
              {selectedTransactions.length !== 1 ? 's' : ''}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="bulk-item">Item</Label>
              <Select value={bulkMapItem} onValueChange={setBulkMapItem}>
                <SelectTrigger>
                  <SelectValue placeholder="Select an item" />
                </SelectTrigger>
                <SelectContent>
                  {items
                    .filter((i) => i.id !== uncategorizedId)
                    .map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowBulkMapDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleBulkMap} disabled={!bulkMapItem}>
              Assign Item
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Delete Confirmation Dialog */}
      <Dialog open={showBulkDeleteDialog} onOpenChange={setShowBulkDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Delete {selectedTransactions.length} Transaction
              {selectedTransactions.length !== 1 ? 's' : ''}?
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently delete {selectedTransactions.length} selected
              transaction{selectedTransactions.length !== 1 ? 's' : ''}? This action cannot be
              undone.
              {transactions.some((t) => t.bankRef && selectedTransactions.includes(t.id)) &&
                ' Linked bank entries will move to Ignored in Bank sync.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowBulkDeleteDialog(false)}
              disabled={bulkDeleting}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleBulkDelete} disabled={bulkDeleting}>
              {bulkDeleting
                ? 'Deleting...'
                : `Delete ${selectedTransactions.length} Transaction${selectedTransactions.length !== 1 ? 's' : ''}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {editingTransaction && (
        <TransactionDialog
          items={items}
          currentMonth={currentMonth}
          transaction={editingTransaction}
          onClose={() => setEditingTransaction(null)}
          onSave={(data) => onUpdateTransaction(editingTransaction.id, data)}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteConfirm} onOpenChange={(open) => !open && setDeleteConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Transaction</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this transaction? This action cannot be undone.
              {transactions.find((t) => t.id === deleteConfirm)?.bankRef &&
                ' The bank entry will move to Ignored in Bank sync. Restoring it returns it to review without your local edits.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (deleteConfirm) {
                  await onDeleteTransaction(deleteConfirm)
                }
                setDeleteConfirm(null)
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

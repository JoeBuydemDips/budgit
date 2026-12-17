import { rememberIcon } from '@/lib/categoryIcons'
import { CategoryAppearance } from '@/components/CategoryAppearance'
import { forwardRef, Fragment, useState, type ReactNode } from 'react'
import { Plus, ChevronDown, Receipt, ListTree, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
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
import { BudgetCreationForm } from '@/components/BudgetCreationForm'
import { BudgetInlineField } from '@/components/BudgetInlineField'
import { BudgetRowMenu } from '@/components/BudgetRowMenu'
import { SortableBudgetEntry } from '@/components/SortableBudgetEntry'
import { BudgetCategoriesDialog } from '@/components/BudgetCategoriesDialog'
import { getBudgetCategories, getCategoriesByItem } from '../../../shared/budgetCategories'
import { CategoryDetailPanel } from '@/components/CategoryDetailPanel'
import { BudgetSummaryPanel } from '@/components/BudgetSummaryPanel'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  MeasuringStrategy,
  closestCorners
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import { restrictToVerticalAxis, restrictToParentElement } from '@dnd-kit/modifiers'
import type {
  Budget,
  BudgetWithComputed,
  BudgetItem,
  BudgetCategoryChange,
  BudgetAllocationUpdate,
  Transaction,
  IncomeSource,
  IncomeSourceUpdate
} from '../../../shared/types'

interface BudgetViewProps {
  initialGroups?: Record<string, boolean>
  onGroupToggle: (id: string, open: boolean) => void
  focusItem?: string
  budget: BudgetWithComputed | null
  items: BudgetItem[]
  transactions: Transaction[]
  loading: boolean
  currentMonth: string
  budgets: Budget[]
  creationLoading: boolean
  onCreateBudget: (month: string, incomeTotal: number, copyFromMonth?: string) => Promise<void>
  onUpdateAllocation: (itemId: string, changes: BudgetAllocationUpdate) => Promise<void>
  uncategorizedId?: string
  onUpdateIncomeSources: (sources: IncomeSource[]) => Promise<void>
  onUpdateIncomeSource: (sourceId: string, changes: IncomeSourceUpdate) => Promise<void>
  onAddItem: (categoryId: string, name: string) => Promise<void>
  onUpdateItem: (id: string, updates: Partial<BudgetItem>) => Promise<void>
  onRemoveFromBudget: (itemId: string) => Promise<void>
  onChangeCategory: (change: BudgetCategoryChange) => Promise<void>
  onAddTransaction: (transaction: Omit<Transaction, 'id' | 'createdAt'>) => Promise<void>
  onUpdateTransaction: (
    id: string,
    updates: Partial<Omit<Transaction, 'id' | 'createdAt'>>
  ) => Promise<void>
  onDeleteTransaction: (id: string) => Promise<void>
}

export function BudgetView({
  initialGroups,
  onGroupToggle,
  focusItem,
  budget,
  items,
  transactions,
  loading,
  currentMonth,
  budgets,
  creationLoading,
  onCreateBudget,
  onUpdateAllocation,
  uncategorizedId,
  onUpdateIncomeSources,
  onUpdateIncomeSource,
  onAddItem,
  onUpdateItem,
  onRemoveFromBudget,
  onChangeCategory,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction
}: BudgetViewProps) {
  const [addingItemIn, setAddingItemIn] = useState<string | null>(null)
  const [showAddIncomeDialog, setShowAddIncomeDialog] = useState(false)
  const [showQuickAddDialog, setShowQuickAddDialog] = useState(false)
  const [quickAddAmount, setQuickAddAmount] = useState('')
  const [quickAddDescription, setQuickAddDescription] = useState('')
  const [quickAddDate, setQuickAddDate] = useState(new Date().toISOString().split('T')[0])
  const [quickAddItemId, setQuickAddItemId] = useState('')
  const [selectedItem, setSelectedItem] = useState<string | null>(focusItem ?? null)
  const [newItemName, setNewItemName] = useState('')
  const [newItemCategory, setNewItemCategory] = useState('')
  const [showCategories, setShowCategories] = useState(false)
  const [savingItem, setSavingItem] = useState(false)
  const [itemError, setItemError] = useState('')
  const [panelError, setPanelError] = useState('')
  const [categoryDraft, setCategoryDraft] = useState<{
    name: string
    color: string
    icon?: string
  }>()
  const [addingCategory, setAddingCategory] = useState(false)
  const [newIncome, setNewIncome] = useState('')
  const [newIncomeName, setNewIncomeName] = useState('')
  // Dashboard shortcuts and item edits open groups only for this visit.
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    const focusedGroup =
      focusItem &&
      getBudgetCategories(budget, items).find((group) => group.itemIds.includes(focusItem))
    return { INCOME: true, ...initialGroups, ...(focusedGroup ? { [focusedGroup.id]: true } : {}) }
  })

  // DnD Kit sensors for drag and drop

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8 // Require 8px movement before starting drag
      }
    }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates
    })
  )

  const toggleGroup = (id: string, open: boolean) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: open }))
    onGroupToggle(id, open)
  }

  const applyPanelChange = async (change: () => Promise<void>) => {
    setPanelError('')
    try {
      await change()
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Could not save the change.')
    }
  }

  const handleItemDragEnd = async (event: DragEndEvent, categoryId: string, itemIds: string[]) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const from = itemIds.indexOf(String(active.id))
    const to = itemIds.indexOf(String(over.id))
    if (from === -1 || to === -1) return

    await applyPanelChange(() =>
      onChangeCategory({
        type: 'reorder-items',
        categoryId,
        itemIds: arrayMove(itemIds, from, to)
      })
    )
  }

  // Handle drag end for income source reordering
  const handleIncomeDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    if (over && active.id !== over.id) {
      const oldIndex = incomeSources.findIndex((s) => s.id === active.id)
      const newIndex = incomeSources.findIndex((s) => s.id === over.id)

      if (oldIndex !== -1 && newIndex !== -1) {
        const reordered = arrayMove(incomeSources, oldIndex, newIndex)
        await applyPanelChange(() => onUpdateIncomeSources(reordered))
      }
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-pulse text-muted-foreground">Loading budget...</div>
      </div>
    )
  }

  if (!budget) {
    return (
      <div className="h-full overflow-y-auto px-4 py-8 md:py-12">
        <Card className="mx-auto max-w-lg">
          <CardHeader>
            <CardTitle className="text-2xl">
              Create a budget for {formatMonth(parseMonthKey(currentMonth))}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <BudgetCreationForm
              key={currentMonth}
              initialMonth={currentMonth}
              budgets={budgets}
              items={items}
              loading={creationLoading}
              onCreate={onCreateBudget}
            />
          </CardContent>
        </Card>
      </div>
    )
  }

  // Calculate totals
  const totalPlanned = budget.allocations.reduce((sum, a) => sum + a.planned, 0)
  const leftToBudget = budget.incomeTotal - totalPlanned
  const totalSpent = budget.computed.totalSpentCategorized
  const availableToSpend = totalPlanned - totalSpent
  const incomeSources = budget.incomeSources || [
    { id: 'default', name: 'Income', planned: budget.incomeTotal, received: 0 }
  ]
  const totalReceived = incomeSources.reduce((sum, s) => sum + s.received, 0)

  const categories = getBudgetCategories(budget, items)
  const activeCategories = categories.filter((category) => !category.archived)
  const archivedCategories = categories.filter(
    (category) => category.archived && category.itemIds.length > 0
  )
  const categoriesByItem = getCategoriesByItem(categories)
  const itemsById = new Map(items.map((item) => [item.id, item]))
  const allocationsByItem = new Map(
    budget.allocations.map((allocation) => [allocation.itemId, allocation])
  )
  const groupedItems = [...activeCategories, ...archivedCategories].map((category) => {
    const groupItems = category.itemIds.flatMap((id) => {
      const item = itemsById.get(id)
      const allocation = allocationsByItem.get(id)
      if (!item || !allocation) return []
      const { planned, spent, carryover } = allocation
      return [{ ...item, planned, spent, carryover, remaining: planned + carryover - spent }]
    })
    return {
      ...category,
      items: groupItems,
      planned: groupItems.reduce((sum, item) => sum + item.planned, 0),
      spent: groupItems.reduce((sum, item) => sum + item.spent, 0)
    }
  })

  const itemBreakdown = groupedItems.map((category) => ({
    group: category.id,
    label: category.name,
    color: category.color,
    planned: category.planned,
    spent: category.spent,
    percentage: budget.incomeTotal > 0 ? (category.planned / budget.incomeTotal) * 100 : 0
  }))

  const openAddItem = (categoryId: string, location: string) => {
    setNewItemCategory(categoryId)
    setNewItemName('')
    setItemError('')
    setAddingItemIn(location)
    if (location !== 'toolbar')
      setExpandedGroups((previous) => ({ ...previous, [categoryId]: true }))
  }

  const handleAddItem = async () => {
    if (savingItem || !newItemName.trim() || !newItemCategory) return
    setSavingItem(true)
    setItemError('')
    try {
      await onAddItem(newItemCategory, newItemName.trim())
      setExpandedGroups((previous) => ({ ...previous, [newItemCategory]: true }))
      setAddingItemIn(null)
    } catch (err) {
      setItemError(err instanceof Error ? err.message : 'Could not add the item.')
    } finally {
      setSavingItem(false)
    }
  }

  const handleCategoryDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const ids = activeCategories.map(({ id }) => id)
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from === -1 || to === -1) return

    await applyPanelChange(() =>
      onChangeCategory({ type: 'reorder-categories', categoryIds: arrayMove(ids, from, to) })
    )
  }

  const handleAddCategory = async () => {
    if (!categoryDraft?.name.trim() || addingCategory) return
    setAddingCategory(true)
    await applyPanelChange(async () => {
      await onChangeCategory({ type: 'add', ...categoryDraft })
      rememberIcon(categoryDraft.icon)
      setCategoryDraft(undefined)
    })
    setAddingCategory(false)
  }

  const moveItem = (itemId: string, categoryId: string) =>
    applyPanelChange(async () => {
      await onChangeCategory({ type: 'move-item', itemId, categoryId })
      setExpandedGroups((previous) => ({ ...previous, [categoryId]: true }))
    })

  const handleAddIncomeSource = async (): Promise<void> => {
    if (!newIncomeName || !newIncome) return
    const newSource: IncomeSource = {
      id: crypto.randomUUID(),
      name: newIncomeName,
      planned: parseFloat(newIncome),
      received: 0
    }
    await onUpdateIncomeSources([...incomeSources, newSource])
    setShowAddIncomeDialog(false)
    setNewIncomeName('')
    setNewIncome('')
  }

  const handleDeleteIncomeSource = async (id: string): Promise<void> => {
    const filtered = incomeSources.filter((s) => s.id !== id)
    if (filtered.length === 0) return // Don't allow deleting all sources
    await onUpdateIncomeSources(filtered)
  }

  const renderItemForm = (chooseCategory = false) => (
    <form
      className="space-y-2 rounded-xl border bg-card p-3"
      onSubmit={(event) => {
        event.preventDefault()
        void handleAddItem()
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-32 flex-1 space-y-1">
          <Label htmlFor="inline-item-name">Item name</Label>
          <Input
            id="inline-item-name"
            autoFocus
            value={newItemName}
            disabled={savingItem}
            onChange={(event) => setNewItemName(event.target.value)}
          />
        </div>
        {chooseCategory && (
          <div className="min-w-36 flex-1 space-y-1">
            <Label htmlFor="inline-item-category">Category</Label>
            <Select
              value={newItemCategory}
              onValueChange={setNewItemCategory}
              disabled={savingItem}
            >
              <SelectTrigger id="inline-item-category">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {activeCategories.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <Button
          type="button"
          variant="ghost"
          disabled={savingItem}
          onClick={() => setAddingItemIn(null)}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={savingItem || !newItemName.trim() || !newItemCategory}>
          Save item
        </Button>
      </div>
      {itemError && (
        <p role="alert" className="text-sm text-destructive">
          {itemError}
        </p>
      )}
    </form>
  )

  const renderCategory = (group: (typeof groupedItems)[number], handle?: ReactNode) => (
    <Card>
      <Collapsible
        open={expandedGroups[group.id] ?? false}
        onOpenChange={(open) => toggleGroup(group.id, open)}
      >
        <CardHeader className={cn(rowGrid, 'space-y-0 p-3')}>
          <div className="flex min-w-0 items-center gap-1">
            {handle}
            <CollapsibleTrigger asChild>
              <ExpandButton name={group.name} open={expandedGroups[group.id]} />
            </CollapsibleTrigger>
            {group.archived ? (
              <span className="min-w-0 truncate text-sm font-medium">{group.name}</span>
            ) : (
              <>
                <CategoryAppearance
                  name={group.name}
                  color={group.color}
                  icon={group.icon}
                  onApply={async ({ icon, color }) => {
                    await onChangeCategory({
                      type: 'edit',
                      categoryId: group.id,
                      color,
                      icon: icon ?? null
                    })
                    if (icon !== group.icon) rememberIcon(icon)
                  }}
                />
                <BudgetInlineField
                  className="flex-1"
                  label={`Edit category name for ${group.name}`}
                  value={group.name}
                  maxLength={60}
                  onSave={(name) => onChangeCategory({ type: 'edit', categoryId: group.id, name })}
                />
              </>
            )}
          </div>
          <RowTotal label="Planned" value={group.planned} />
          <RowTotal label="Spent" value={group.spent} />
          <BudgetRowMenu
            label={`Actions for category ${group.name}`}
            actions={[
              group.archived
                ? {
                    label: 'Restore category',
                    onSelect: () =>
                      void applyPanelChange(() =>
                        onChangeCategory({ type: 'restore', categoryId: group.id })
                      )
                  }
                : {
                    label: 'Remove from future copies',
                    destructive: true,
                    onSelect: () =>
                      void applyPanelChange(() =>
                        onChangeCategory({ type: 'archive', categoryId: group.id })
                      )
                  }
            ]}
          />
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="px-0 pb-2 pt-0">
            {group.items.length === 0 ? (
              <p className="px-4 py-2 text-sm text-muted-foreground">No items yet</p>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={(event) => handleItemDragEnd(event, group.id, group.itemIds)}
                modifiers={[restrictToVerticalAxis, restrictToParentElement]}
                measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
              >
                <SortableContext items={group.itemIds} strategy={verticalListSortingStrategy}>
                  {group.items.map((item) => (
                    <SortableBudgetEntry
                      key={item.id}
                      id={item.id}
                      label={`Reorder item ${item.name}`}
                    >
                      {(itemHandle) => (
                        <>
                          <div
                            ref={focusItem === item.id ? focusRow : undefined}
                            className={cn(rowGrid, 'border-t px-3 py-1.5')}
                          >
                            <div className="flex min-w-0 items-center gap-1">
                              {itemHandle}
                              <BudgetInlineField
                                className="flex-1"
                                label={`Edit item name for ${item.name}`}
                                value={item.name}
                                onSave={(name) => onUpdateAllocation(item.id, { name })}
                              />
                              {item.carryover > 0 && (
                                <Badge
                                  variant="outline"
                                  className="hidden shrink-0 sm:inline-flex"
                                  title="Rollover"
                                >
                                  +{formatCurrency(item.carryover)}
                                </Badge>
                              )}
                            </div>
                            <BudgetInlineField
                              amount
                              label={`Edit planned amount for ${item.name}`}
                              value={String(item.planned)}
                              onSave={(value) =>
                                onUpdateAllocation(item.id, { planned: Number(value) })
                              }
                            />
                            <span
                              className="truncate px-1.5 text-right text-sm tabular-nums"
                              title={formatCurrency(item.spent)}
                            >
                              {formatCurrency(item.spent)}
                            </span>
                            <BudgetRowMenu
                              label={`Actions for item ${item.name}`}
                              moveTo={activeCategories
                                .filter(({ id }) => id !== group.id)
                                .map(({ id, name }) => ({
                                  id,
                                  label: name,
                                  onSelect: () => void moveItem(item.id, id)
                                }))}
                              actions={[
                                {
                                  label:
                                    selectedItem === item.id ? 'Hide activity' : 'View activity',
                                  onSelect: () =>
                                    setSelectedItem(selectedItem === item.id ? null : item.id)
                                },
                                {
                                  label: item.rolloverEnabled
                                    ? 'Disable rollover'
                                    : 'Enable rollover',
                                  onSelect: () =>
                                    void applyPanelChange(() =>
                                      onUpdateItem(item.id, {
                                        rolloverEnabled: !item.rolloverEnabled
                                      })
                                    )
                                },
                                {
                                  label: 'Remove item from budget',
                                  destructive: true,
                                  onSelect: () =>
                                    void applyPanelChange(() => onRemoveFromBudget(item.id))
                                }
                              ]}
                            />
                          </div>
                          {selectedItem === item.id && (
                            <div className="mx-3 mb-2 h-[420px] overflow-hidden rounded-xl border">
                              <CategoryDetailPanel
                                item={item}
                                transactions={transactions}
                                items={items}
                                learnedMappings={[]}
                                currentMonth={currentMonth}
                                onClose={() => setSelectedItem(null)}
                                uncategorizedId={uncategorizedId}
                                categoriesByItem={categoriesByItem}
                                onUpdateTransaction={onUpdateTransaction}
                                onDeleteTransaction={onDeleteTransaction}
                                onAddTransaction={onAddTransaction}
                              />
                            </div>
                          )}
                        </>
                      )}
                    </SortableBudgetEntry>
                  ))}
                </SortableContext>
              </DndContext>
            )}
            {!group.archived &&
              (addingItemIn === group.id ? (
                <div className="px-3 py-2">{renderItemForm()}</div>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-3 mt-1 text-primary"
                  onClick={() => openAddItem(group.id, group.id)}
                >
                  <Plus aria-hidden="true" />
                  Add item
                </Button>
              ))}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  )

  return (
    <div className="@container/budget flex h-full min-w-0">
      {/* Left Column - Budget Editor */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Always-visible plan summary */}
        <div className="z-10 border-b bg-background/90 px-4 py-4 backdrop-blur-xl md:px-8">
          <div className="flex flex-col gap-3 @min-[940px]/budget:flex-row @min-[940px]/budget:items-center @min-[940px]/budget:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                Monthly plan
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em]">
                {formatMonth(parseMonthKey(currentMonth))}
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={activeCategories.length === 0}
                onClick={() =>
                  openAddItem(
                    (activeCategories.find(({ id }) => id === 'NEEDS') ?? activeCategories[0]).id,
                    'toolbar'
                  )
                }
              >
                <Plus className="h-4 w-4" />
                Add item
              </Button>

              <Button size="sm" onClick={() => setShowQuickAddDialog(true)}>
                <Receipt className="h-4 w-4" />
                Add expense
              </Button>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 @min-[760px]/budget:grid-cols-4">
            <PlanMetric label="Income" value={budget.incomeTotal} />
            <PlanMetric label="Assigned" value={totalPlanned} />
            <PlanMetric label="Spent" value={totalSpent} />
            <PlanMetric
              label={
                leftToBudget === 0
                  ? 'Available'
                  : leftToBudget > 0
                    ? 'Left to assign'
                    : 'Overassigned'
              }
              value={leftToBudget === 0 ? availableToSpend : Math.abs(leftToBudget)}
              valueClassName={cn(
                leftToBudget === 0 && availableToSpend >= 0 && 'text-emerald-600',
                leftToBudget === 0 && availableToSpend < 0 && 'text-red-600',
                leftToBudget > 0 && 'text-amber-600',
                leftToBudget < 0 && 'text-red-600'
              )}
            />
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4 pt-4 md:px-8 md:pb-8">
          <Card>
            <Collapsible
              open={expandedGroups.INCOME}
              onOpenChange={(open) => toggleGroup('INCOME', open)}
            >
              <CardHeader className={cn(rowGrid, 'space-y-0 p-3')}>
                <div className="flex min-w-0 items-center gap-1">
                  <CollapsibleTrigger asChild>
                    <ExpandButton name="income" open={expandedGroups.INCOME} />
                  </CollapsibleTrigger>
                  <CardTitle className="truncate text-sm">Income</CardTitle>
                </div>
                <RowTotal label="Planned" value={budget.incomeTotal} />
                <RowTotal label="Received" value={totalReceived} />
              </CardHeader>
              <CollapsibleContent>
                <CardContent className="px-0 pb-2 pt-0">
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleIncomeDragEnd}
                    modifiers={[restrictToVerticalAxis, restrictToParentElement]}
                  >
                    <SortableContext
                      items={incomeSources.map(({ id }) => id)}
                      strategy={verticalListSortingStrategy}
                    >
                      {incomeSources.map((source) => (
                        <SortableBudgetEntry
                          key={source.id}
                          id={source.id}
                          label={`Reorder income source ${source.name}`}
                        >
                          {(handle) => (
                            <div className={cn(rowGrid, 'border-t px-3 py-1.5')}>
                              <div className="flex min-w-0 items-center gap-1">
                                {handle}
                                <BudgetInlineField
                                  className="flex-1"
                                  label={`Edit income source ${source.name}`}
                                  value={source.name}
                                  onSave={(name) => onUpdateIncomeSource(source.id, { name })}
                                />
                              </div>
                              <BudgetInlineField
                                amount
                                label={`Edit planned income for ${source.name}`}
                                value={String(source.planned)}
                                onSave={(value) =>
                                  onUpdateIncomeSource(source.id, { planned: Number(value) })
                                }
                              />
                              <BudgetInlineField
                                amount
                                label={`Edit received income for ${source.name}`}
                                value={String(source.received)}
                                onSave={(value) =>
                                  onUpdateIncomeSource(source.id, { received: Number(value) })
                                }
                              />
                              {incomeSources.length > 1 && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="size-8 text-muted-foreground hover:text-destructive"
                                  aria-label={`Remove income source ${source.name}`}
                                  onClick={() =>
                                    applyPanelChange(() => handleDeleteIncomeSource(source.id))
                                  }
                                >
                                  <Trash2 aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                          )}
                        </SortableBudgetEntry>
                      ))}
                    </SortableContext>
                  </DndContext>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-3 mt-1 text-primary"
                    onClick={() => setShowAddIncomeDialog(true)}
                  >
                    <Plus aria-hidden="true" />
                    Add income
                  </Button>
                </CardContent>
              </CollapsibleContent>
            </Collapsible>
          </Card>

          <section aria-labelledby="budget-categories-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="budget-categories-heading" className="text-sm font-semibold">
                Categories
              </h2>
              <div className="flex flex-wrap items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => setShowCategories(true)}>
                  <ListTree aria-hidden="true" />
                  Manage categories
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCategoryDraft({ name: '', color: '#3b82f6' })}
                >
                  <Plus aria-hidden="true" />
                  Add category
                </Button>
              </div>
            </div>

            {panelError && (
              <p role="alert" className="text-sm text-destructive">
                {panelError}
              </p>
            )}
            {categoryDraft && (
              <form
                className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  void handleAddCategory()
                }}
              >
                <div className="min-w-28 flex-1 space-y-1">
                  <Label htmlFor="inline-new-category">Category name</Label>
                  <Input
                    id="inline-new-category"
                    autoFocus
                    maxLength={60}
                    value={categoryDraft.name}
                    onChange={(event) =>
                      setCategoryDraft({ ...categoryDraft, name: event.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-xs font-medium">Style</span>
                  <CategoryAppearance
                    {...categoryDraft}
                    onApply={(style) => setCategoryDraft({ ...categoryDraft, ...style })}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={addingCategory}
                  onClick={() => setCategoryDraft(undefined)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={addingCategory || !categoryDraft.name.trim()}>
                  Save category
                </Button>
              </form>
            )}
            {addingItemIn === 'toolbar' && renderItemForm(true)}
            <DndContext
              sensors={sensors}
              collisionDetection={closestCorners}
              onDragEnd={handleCategoryDragEnd}
              modifiers={[restrictToVerticalAxis]}
            >
              <SortableContext
                items={activeCategories.map(({ id }) => id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-3">
                  {groupedItems
                    .filter((group) => !group.archived)
                    .map((group) => (
                      <SortableBudgetEntry
                        key={group.id}
                        id={group.id}
                        label={`Reorder category ${group.name}`}
                      >
                        {(handle) => renderCategory(group, handle)}
                      </SortableBudgetEntry>
                    ))}
                </div>
              </SortableContext>
            </DndContext>
            {archivedCategories.length > 0 && (
              <details className="space-y-3 rounded-xl border p-3">
                <summary className="cursor-pointer text-sm font-medium">Removed categories</summary>
                {groupedItems
                  .filter((group) => group.archived)
                  .map((group) => (
                    <Fragment key={group.id}>{renderCategory(group)}</Fragment>
                  ))}
              </details>
            )}
          </section>
        </div>
      </div>

      <div className="hidden w-[320px] shrink-0 border-l bg-muted/30 @min-[900px]/budget:block">
        <BudgetSummaryPanel
          incomeTotal={budget.incomeTotal}
          totalPlanned={totalPlanned}
          totalSpent={budget.computed.totalSpentCategorized}
          leftToBudget={leftToBudget}
          categoryBreakdown={itemBreakdown}
          categoriesByItem={categoriesByItem}
          transactions={transactions}
          items={items}
          currentMonth={currentMonth}
        />
      </div>

      {/* Dialogs */}

      {showCategories && (
        <BudgetCategoriesDialog
          categories={categories}
          onChange={onChangeCategory}
          onClose={() => setShowCategories(false)}
        />
      )}

      <Dialog open={showAddIncomeDialog} onOpenChange={setShowAddIncomeDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Income Source</DialogTitle>
            <DialogDescription>Add another income source to your budget.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Income Name</Label>
              <Input
                placeholder="e.g., Salary, Freelance, Side Hustle"
                value={newIncomeName}
                onChange={(e) => setNewIncomeName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Planned Amount</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  $
                </span>
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  className="pl-7"
                  value={newIncome}
                  onChange={(e) => {
                    const val = e.target.value.replace(/[^0-9.]/g, '')
                    setNewIncome(val)
                  }}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddIncomeDialog(false)}>
              Cancel
            </Button>
            <Button disabled={!newIncomeName || !newIncome} onClick={handleAddIncomeSource}>
              Add Income
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Quick Add Expense Dialog */}
      <Dialog open={showQuickAddDialog} onOpenChange={setShowQuickAddDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Expense</DialogTitle>
            <DialogDescription>Track a new expense</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {/* Large Amount Input */}
            <div className="text-center">
              <div className="relative inline-block">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-3xl text-muted-foreground">
                  $
                </span>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={quickAddAmount}
                  onChange={(e) => {
                    const val = e.target.value.replace(/[^0-9.]/g, '')
                    setQuickAddAmount(val)
                  }}
                  placeholder="0.00"
                  className="text-center text-4xl font-bold h-16 pl-8 pr-4 w-48 border-primary/50 focus:border-primary"
                  autoFocus
                />
              </div>
            </div>

            <div className="grid gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="quick-date">Date</Label>
                  <Input
                    id="quick-date"
                    type="date"
                    value={quickAddDate}
                    onChange={(e) => setQuickAddDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="quick-description">Description</Label>
                  <Input
                    id="quick-description"
                    value={quickAddDescription}
                    onChange={(e) => setQuickAddDescription(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Item</Label>
                <Select value={quickAddItemId} onValueChange={setQuickAddItemId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select an item" />
                  </SelectTrigger>
                  <SelectContent>
                    {groupedItems
                      .filter((group) => !group.archived)
                      .map((group) =>
                        group.items.map((item) => (
                          <SelectItem key={item.id} value={item.id}>
                            <div className="flex items-center gap-2">
                              <div
                                className="w-2 h-2 rounded-full"
                                style={{ backgroundColor: group.color }}
                              />
                              {item.name}
                            </div>
                          </SelectItem>
                        ))
                      )}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowQuickAddDialog(false)}>
              Cancel
            </Button>
            <Button
              disabled={!quickAddAmount || parseFloat(quickAddAmount) <= 0 || !quickAddItemId}
              onClick={async () => {
                const item = items.find((i) => i.id === quickAddItemId)
                await onAddTransaction({
                  amount: parseFloat(quickAddAmount),
                  description: quickAddDescription || item?.name || '',
                  date: quickAddDate,
                  itemId: quickAddItemId,
                  budgetMonth: currentMonth
                })
                setShowQuickAddDialog(false)
                setQuickAddAmount('')
                setQuickAddDescription('')
                setQuickAddItemId('')
              }}
            >
              Track Expense
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

interface PlanMetricProps {
  label: string
  value: number
  valueClassName?: string
}

function PlanMetric({ label, value, valueClassName }: PlanMetricProps): React.JSX.Element {
  return (
    <div className="flex min-h-16 flex-col justify-center rounded-xl border bg-card/70 px-3 py-2.5">
      <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          'mt-0.5 text-[15px] font-semibold tracking-[-0.015em] tabular-nums',
          valueClassName
        )}
      >
        {formatCurrency(value)}
      </p>
    </div>
  )
}

const rowGrid =
  'grid grid-cols-[minmax(0,1fr)_minmax(4.6rem,0.28fr)_minmax(4.6rem,0.28fr)_2rem] items-center gap-1.5'

const ExpandButton = forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<'button'> & {
    name: string
    open?: boolean
  }
>(({ name, open, ...props }, ref) => (
  <Button
    ref={ref}
    {...props}
    variant="ghost"
    size="icon"
    className="size-7 shrink-0 text-muted-foreground"
    aria-label={`${open ? 'Collapse' : 'Expand'} ${name}`}
  >
    <ChevronDown aria-hidden="true" className={cn('transition-transform', open && 'rotate-180')} />
  </Button>
))
ExpandButton.displayName = 'ExpandButton'

function RowTotal({ label, value }: { label: string; value: number }) {
  const amount = formatCurrency(value)
  return (
    <div className="min-w-0 px-1.5 text-right">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="truncate text-sm font-semibold tabular-nums" title={amount}>
        {amount}
      </p>
    </div>
  )
}

function focusRow(row: HTMLDivElement | null): void {
  row?.scrollIntoView({ block: 'center' })
}

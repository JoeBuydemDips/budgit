import { useState } from 'react'
import { ArrowDown, ArrowUp, Archive, Pencil, Plus, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { BudgetCategory, BudgetCategoryChange } from '../../../shared/types'

interface BudgetCategoriesDialogProps {
  categories: BudgetCategory[]
  onChange: (change: BudgetCategoryChange) => Promise<void>
  onClose: () => void
}

export function BudgetCategoriesDialog({
  categories,
  onChange,
  onClose
}: BudgetCategoriesDialogProps) {
  const [editor, setEditor] = useState<{ id?: string; name: string; color: string }>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const active = categories.filter((category) => !category.archived)
  const archived = categories.filter((category) => category.archived)

  const save = async (change: BudgetCategoryChange) => {
    setSaving(true)
    setError('')
    try {
      await onChange(change)
      if (change.type === 'add' || change.type === 'edit') setEditor(undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the category change.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Budget categories</DialogTitle>
          <DialogDescription>
            Changes apply to this month. Copies use its active categories, colors, and order.
            Removing a category keeps its saved items and transactions available under Removed
            categories.
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y rounded-lg border">
          {active.map((category, index) => (
            <li key={category.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: category.color }}
                />
                <span className="break-words">{category.name}</span>
              </span>
              <div className="flex shrink-0 gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Move ${category.name} up`}
                  disabled={saving || index === 0}
                  onClick={() => save({ type: 'reorder', categoryId: category.id, direction: -1 })}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Move ${category.name} down`}
                  disabled={saving || index === active.length - 1}
                  onClick={() => save({ type: 'reorder', categoryId: category.id, direction: 1 })}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Edit ${category.name}`}
                  disabled={saving}
                  onClick={() => setEditor(category)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive"
                  aria-label={`Remove ${category.name} from future copies`}
                  disabled={saving}
                  onClick={() => {
                    if (editor?.id === category.id) setEditor(undefined)
                    void save({ type: 'archive', categoryId: category.id })
                  }}
                >
                  <Archive className="h-4 w-4" />
                </Button>
              </div>
            </li>
          ))}
          {active.length === 0 && (
            <li className="p-3 text-sm text-muted-foreground">No active categories.</li>
          )}
        </ul>

        {editor ? (
          <form
            className="space-y-3 rounded-lg border bg-muted/30 p-3"
            onSubmit={(event) => {
              event.preventDefault()
              if (saving || !editor.name.trim()) return
              const { id, name, color } = editor
              void save(
                id ? { type: 'edit', categoryId: id, name, color } : { type: 'add', name, color }
              )
            }}
          >
            <div className="flex items-end gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <Label htmlFor="budget-category-name">Category name</Label>
                <Input
                  id="budget-category-name"
                  value={editor.name}
                  maxLength={60}
                  autoFocus
                  disabled={saving}
                  onChange={(event) => setEditor({ ...editor, name: event.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="budget-category-color">Color</Label>
                <Input
                  id="budget-category-color"
                  type="color"
                  value={editor.color}
                  className="w-14 p-1"
                  disabled={saving}
                  onChange={(event) => setEditor({ ...editor, color: event.target.value })}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={saving}
                onClick={() => setEditor(undefined)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !editor.name.trim()}>
                {editor.id ? 'Save category' : 'Add category'}
              </Button>
            </div>
          </form>
        ) : (
          <Button
            variant="outline"
            disabled={saving}
            onClick={() => setEditor({ name: '', color: '#3b82f6' })}
          >
            <Plus className="h-4 w-4" />
            Add category
          </Button>
        )}

        {archived.length > 0 && (
          <details className="rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-medium">
              Removed categories ({archived.length})
            </summary>
            <ul className="mt-2 divide-y">
              {archived.map((category) => (
                <li key={category.id} className="flex items-center justify-between gap-3 py-1">
                  <span>{category.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={saving}
                    aria-label={`Restore ${category.name}`}
                    onClick={() => save({ type: 'restore', categoryId: category.id })}
                  >
                    <RotateCcw className="h-4 w-4" /> Restore
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}

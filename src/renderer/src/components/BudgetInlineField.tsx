import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn, formatCurrency } from '@/lib/utils'

interface BudgetInlineFieldProps {
  label: string
  value: string
  amount?: boolean
  maxLength?: number
  className?: string
  onSave: (value: string) => Promise<void>
}

export function BudgetInlineField({
  label,
  value,
  amount,
  maxLength,
  className,
  onSave
}: BudgetInlineFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const shown = amount ? formatCurrency(Number(value)) : value

  const save = async () => {
    if (draft === null || saving) return
    const trimmed = draft.trim()
    if (trimmed === value || (amount && trimmed !== '' && Number(trimmed) === Number(value))) {
      setDraft(null)
      setError('')
      return
    }

    if (!trimmed || (amount && !/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(trimmed))) {
      setError(amount ? 'Enter an amount with up to two decimal places.' : 'Enter a name.')
      return
    }

    setSaving(true)
    setError('')
    try {
      await onSave(trimmed)
      setDraft(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the change.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={cn('min-w-0', className)}>
      {draft === null ? (
        <button
          type="button"
          aria-label={`${label}, ${shown}`}
          title={label}
          className={cn(
            'group/field flex h-8 w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 font-medium hover:bg-accent focus-visible:bg-accent focus-visible:outline-2 focus-visible:outline-ring',
            amount ? 'justify-end tabular-nums' : 'text-left'
          )}
          onClick={() => setDraft(value)}
        >
          <span className="truncate">{shown}</span>
          <Pencil
            aria-hidden="true"
            className="size-3 shrink-0 text-muted-foreground opacity-60 group-hover/field:opacity-100 group-focus-visible/field:opacity-100"
          />
        </button>
      ) : (
        <>
          <Input
            aria-label={label}
            aria-invalid={Boolean(error)}
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            value={draft}
            maxLength={maxLength}
            inputMode={amount ? 'decimal' : undefined}
            readOnly={saving}
            onChange={(event) => {
              setDraft(event.target.value)
              setError('')
            }}
            onBlur={() => void save()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.blur()
              }
              if (event.key === 'Escape' && !saving) {
                event.preventDefault()
                setDraft(null)
                setError('')
              }
            }}
            className={cn('h-8 px-1.5 text-sm', amount && 'text-right tabular-nums')}
          />
          {error && (
            <p role="alert" className="mt-1 break-words text-xs text-destructive">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  )
}

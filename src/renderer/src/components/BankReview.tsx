import { useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  RotateCcw,
  Wallet,
  CreditCard,
  ChevronDown
} from 'lucide-react'
import type { BankState, BankRequest } from '../../../shared/bank'
import { bankKind } from '../../../shared/bankReview'
import { Button } from '@/components/ui/button'
import { cn, formatCurrency } from '@/lib/utils'

const styles = {
  expense: ['Expense', ArrowUpRight, 'text-orange-700 bg-orange-500/10 dark:text-orange-300'],
  income: ['Income', Wallet, 'text-emerald-700 bg-emerald-500/10 dark:text-emerald-300'],
  refund: ['Refund', RotateCcw, 'text-cyan-700 bg-cyan-500/10 dark:text-cyan-300'],
  credit: ['Credit', ArrowDownLeft, 'text-teal-700 bg-teal-500/10 dark:text-teal-300'],
  payment: [
    'Possible card payment',
    CreditCard,
    'text-amber-700 bg-amber-500/10 dark:text-amber-300'
  ],
  transfer: [
    'Possible transfer',
    ArrowLeftRight,
    'text-violet-700 bg-violet-500/10 dark:text-violet-300'
  ]
} as const

type Preview = NonNullable<BankState['preview']>
export function BankReview({
  preview,
  sandbox,
  busy,
  run
}: {
  preview: Preview
  sandbox: boolean
  busy: boolean
  run: (req: BankRequest) => void
}) {
  const { rows, items } = preview
  const [itemIds, setItems] = useState(() => rows.map((row) => row.suggestion))
  const [selected, setSelected] = useState(() => rows.map((row) => !row.duplicate))
  const [matches, setMatches] = useState(() => rows.map(() => ''))
  const [remember, setRemember] = useState(() => rows.map(() => false))
  const matched = matches.filter(Boolean).length
  const [focused, setFocused] = useState(false)
  const [expanded, setExpanded] = useState<number>()
  const details = rows
    .map((row, i) => {
      const kind = bankKind(row)
      const attention =
        row.duplicate ||
        kind === 'payment' ||
        kind === 'transfer' ||
        (kind === 'expense' && !itemIds[i])
      return { row, i, kind, attention }
    })
    .sort((a, b) => b.row.date.localeCompare(a.row.date))
  const count = details.filter((d) => d.attention).length
  const indices = selected.flatMap((yes, i) => (yes ? [i] : []))
  if (!rows.length && !preview.changed)
    return (
      <p className="rounded-xl bg-muted/50 p-4 text-sm">
        No new posted activity.{' '}
        {preview.pending
          ? preview.pending + ' pending excluded.'
          : 'New connections can take a few minutes.'}
      </p>
    )
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl bg-muted p-1">
          {[false, true].map((flag) => (
            <Button
              key={String(flag)}
              size="sm"
              disabled={busy}
              aria-pressed={focused === flag}
              variant="ghost"
              className={cn('h-8 text-xs', focused === flag && 'bg-background shadow-sm')}
              onClick={() => setFocused(flag)}
            >
              {flag ? 'Needs review' : 'All'} · {flag ? count : rows.length}
            </Button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground">
          {preview.pending} pending excluded · {rows.filter((r) => r.duplicate).length} possible
          duplicates
        </span>
      </div>
      {preview.changed > 0 && (
        <p role="alert" className="text-sm">
          {preview.changed} saved entries changed or were removed at the bank. Review them in
          Transactions.
        </p>
      )}
      <div className="max-h-[43vh] divide-y overflow-y-auto rounded-xl border px-3">
        {focused && !count && (
          <p className="py-6 text-center text-sm text-muted-foreground">No flagged entries.</p>
        )}
        {details
          .filter((d) => !focused || d.attention)
          .map(({ row, i, kind }) => {
            const [title, Icon, tone] = styles[kind]
            const name = row.merchant || row.description
            const date = new Date(row.date + 'T12:00:00').toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric'
            })
            const account = row.accountId === 'capital-one-credit' ? 'Credit card' : 'Checking'
            return (
              <div key={i} className="py-3">
                <div className="flex flex-wrap items-center gap-3">
                  {!sandbox && (
                    <input
                      aria-label={'Include ' + name + ' ' + row.date}
                      type="checkbox"
                      disabled={busy || !!matches[i]}
                      checked={selected[i]}
                      onChange={(e) =>
                        setSelected(selected.map((v, j) => (i === j ? e.target.checked : v)))
                      }
                    />
                  )}
                  <button
                    type="button"
                    aria-expanded={expanded === i}
                    onClick={() => setExpanded(expanded === i ? undefined : i)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className={cn('rounded-xl p-2', tone)}>
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 text-sm font-medium">
                        <span className="truncate">{name}</span>
                        <ChevronDown
                          className={cn(
                            'size-3 shrink-0 text-muted-foreground',
                            expanded === i && 'rotate-180'
                          )}
                        />
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {date} · {account}
                      </span>
                      {row.duplicate && (
                        <span className="text-xs text-amber-700 dark:text-amber-300">
                          {matches[i] ? 'Match selected' : 'Possible duplicate'}
                        </span>
                      )}
                    </span>
                  </button>
                  <div
                    className={
                      kind === 'expense'
                        ? 'order-last w-full sm:order-none sm:w-36'
                        : 'hidden sm:block sm:w-36'
                    }
                  >
                    {kind === 'expense' ? (
                      <select
                        aria-label={'Budget item for ' + name}
                        className="w-full truncate rounded-lg border bg-background px-2 py-1.5 text-xs"
                        value={itemIds[i]}
                        disabled={busy || !!matches[i] || !items.length}
                        onChange={(e) =>
                          setItems(itemIds.map((v, j) => (i === j ? e.target.value : v)))
                        }
                      >
                        <option value="">Uncategorized</option>
                        {items.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                  <div className="min-w-24 text-right">
                    <p className="text-sm font-semibold tabular-nums">
                      {row.amount > 0 ? '−' : '+'}
                      {formatCurrency(Math.abs(row.amount))}
                    </p>
                    <span
                      className={cn(
                        'inline-block rounded-md px-1.5 py-0.5 text-[11px] font-medium',
                        tone
                      )}
                    >
                      {title}
                    </span>
                  </div>
                </div>
                {expanded === i && (
                  <div className="mt-2 space-y-1 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                    <p className="break-words">Bank description · {row.description}</p>
                    {!!row.candidates?.length && !sandbox && (
                      <label className="block">
                        Match an existing entry with the same date and amount
                        <select
                          className="mt-1 block w-full rounded border bg-background p-2"
                          disabled={busy}
                          value={matches[i]}
                          onChange={(e) => {
                            setMatches(matches.map((v, j) => (i === j ? e.target.value : v)))
                            setSelected(selected.map((v, j) => (i === j ? false : v)))
                          }}
                        >
                          <option value="">No match</option>
                          {row.candidates.map((c) => (
                            <option
                              key={c.id}
                              disabled={matches.includes(c.id) && matches[i] !== c.id}
                              value={c.id}
                            >
                              {c.description || 'Untitled'} · {row.date} ·{' '}
                              {formatCurrency(Math.abs(row.amount))}
                            </option>
                          ))}
                        </select>
                        Matching keeps your original entry and budget item.
                      </label>
                    )}
                    {kind === 'expense' && !sandbox && selected[i] && itemIds[i] && (
                      <label className="flex items-center gap-2">
                        <input
                          disabled={busy}
                          type="checkbox"
                          checked={remember[i]}
                          onChange={(e) =>
                            setRemember(remember.map((v, j) => (i === j ? e.target.checked : v)))
                          }
                        />
                        Remember this budget item for {name}
                      </label>
                    )}
                    {row.suggestion && (
                      <p>
                        Suggested budget item ·{' '}
                        {items.find((item) => item.id === row.suggestion)?.name}
                      </p>
                    )}
                    {kind === 'payment' && (
                      <p>
                        After import, review both sides in Transactions. Only confirmed card
                        payments are excluded from spending.
                      </p>
                    )}
                    {kind === 'transfer' && (
                      <p>
                        This is a suggestion. Importing does not automatically exclude this
                        transaction from totals.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )
          })}
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Select a merchant to see the original description.{' '}
          {sandbox
            ? 'Changes here are for practice only.'
            : 'Check suggested items before importing. Card payments need confirmation after import.'}
        </p>
        {!sandbox && (
          <Button
            disabled={busy || (!indices.length && !matched)}
            onClick={() =>
              run({
                action: 'save',
                batch: preview.batch,
                indices,
                itemIds,
                matches,
                remember: indices.filter((i) => remember[i] && itemIds[i])
              })
            }
          >
            {matched
              ? 'Match ' + matched + (indices.length ? ' · Import ' + indices.length : '')
              : 'Import ' + indices.length + ' selected'}
          </Button>
        )}
      </div>
    </div>
  )
}

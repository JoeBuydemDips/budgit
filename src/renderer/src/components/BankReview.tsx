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
import type { BankState, BankRequest, Purpose } from '../../../shared/bank'
import {
  bankPaymentPairs,
  bankKind,
  needsPurpose,
  purposeKey,
  purposeLabels,
  purposeOptions,
  usesBudgetItem
} from '../../../shared/bankReview'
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
export function PaymentExample({ month }: { month: string }) {
  const entry = (
    day: string,
    description: string,
    amount: number,
    accountId: Preview['accounts'][number] = 'capital-one-credit'
  ) => ({
    date: month + '-' + day,
    description,
    amount,
    accountId,
    duplicate: false,
    suggestion: ''
  })
  const rows = [
    entry('03', 'Groceries', 150),
    entry('07', 'Utilities', 200),
    entry('12', 'Capital One mobile payment', 350, 'capital-one-checking'),
    entry('14', 'Payment Thank You', -350)
  ]
  return (
    <details className="border-t pt-3 text-sm">
      <summary className="cursor-pointer text-muted-foreground">Try a sample card payment</summary>
      <p className="my-3 text-xs text-muted-foreground">
        Local example · Two purchases and one payment shown on both accounts. Toggle the payment to
        see how spending changes.
      </p>
      <BankReview
        sandbox
        example
        busy={false}
        run={() => undefined}
        preview={{
          batch: 'example',
          items: [],
          rows,
          pending: 0,
          changed: 0,
          accounts: ['capital-one-checking', 'capital-one-credit']
        }}
      />
    </details>
  )
}

export function BankReview({
  preview,
  example = false,
  sandbox,
  busy,
  run
}: {
  preview: Preview
  example?: boolean
  sandbox: boolean
  busy: boolean
  run: (req: BankRequest) => void
}) {
  const { rows, items } = preview
  const itemIds = rows.map((row) => row.savedItemId ?? row.suggestion)
  const [selected, setSelected] = useState(() =>
    rows.map((row) => !row.duplicate && !row.previous && !row.ignored && !needsPurpose(row))
  )
  const [matches, setMatches] = useState(() => rows.map(() => ''))
  const [remember, setRemember] = useState(() => rows.map(() => false))
  const ignored = rows.flatMap((r, i) => (r.ignored ? [i] : []))
  const changes = preview.changes ?? []
  const resolved = changes.filter((c) => c.resolved).length
  const pairs = bankPaymentPairs(rows).filter(([i, j]) => !rows[i].ignored && !rows[j].ignored)
  const [confirmed, setConfirmed] = useState<number[]>([])
  const linked = new Set(pairs.filter(([i]) => confirmed.includes(i)).flat())
  const matched = matches.filter(Boolean).length
  function replaceSelection(pair: number[] = []): void {
    setSelected(rows.map((_, i) => pair.includes(i)))
    setMatches(rows.map(() => ''))
    setRemember(rows.map(() => false))
    setConfirmed([])
  }

  const [focused, setFocused] = useState(false)
  const [expanded, setExpanded] = useState<number>()
  const details = rows
    .map((row, i) => {
      const kind = bankKind(row)
      const attention =
        !!row.previous ||
        row.duplicate ||
        kind === 'payment' ||
        needsPurpose(row) ||
        (kind === 'expense' && !itemIds[i])
      return { row, i, kind, attention }
    })
    .filter((d) => !d.row.ignored)
    .sort((a, b) => b.row.date.localeCompare(a.row.date))
  const count = details.filter((d) => d.attention).length
  const indices = selected.flatMap((yes, i) => (yes && !rows[i].ignored ? [i] : []))
  if (!rows.length && !changes.length)
    return (
      <p className="rounded-xl bg-muted/50 p-4 text-sm">
        No new posted activity.{' '}
        {preview.pending
          ? preview.pending + ' pending excluded.'
          : 'New connections can take a few minutes.'}
      </p>
    )
  function changeLine(c: (typeof changes)[number], index: number) {
    return (
      <div
        key={index}
        className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-xs"
      >
        <div className="min-w-0 break-words">
          <p className="font-medium">{c.description}</p>
          <p>
            {c.archived ? 'Ignored' : 'In Budgit'} · {c.previousDate} ·{' '}
            {formatCurrency(c.previousAmount)}
          </p>
          {c.lastReviewed && (
            <p>
              Last reviewed · {c.lastReviewed.status} · {c.lastReviewed.date} ·{' '}
              {formatCurrency(c.lastReviewed.amount)}
            </p>
          )}
          <p>
            Bank ·{' '}
            {c.status === 'removed'
              ? 'Removed'
              : (c.status === 'pending' ? 'Pending · ' : '') +
                c.date +
                ' · ' +
                formatCurrency(c.amount)}
          </p>
        </div>
        {!(c.archived && c.resolved) && (
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() =>
              run({
                action: 'decide',
                batch: preview.batch,
                index,
                decision: c.resolved ? 'reopen' : 'resolve'
              })
            }
          >
            {c.resolved ? 'Reopen' : c.archived ? 'Acknowledge' : 'Keep my entry'}
          </Button>
        )}
      </div>
    )
  }
  return (
    <div className="min-w-0 space-y-3">
      {preview.changed > 0 && (
        <section className="rounded-xl border p-3">
          <p className="text-sm font-medium">Bank changes · {preview.changed}</p>
          <p className="text-xs text-muted-foreground">
            Acknowledging a change leaves your budget untouched. Edit saved entries in Transactions.
          </p>
          {changes.map((c, i) => !c.resolved && changeLine(c, i))}
        </section>
      )}
      {resolved > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer">Resolved · {resolved}</summary>
          {changes.map((c, i) => c.resolved && changeLine(c, i))}
        </details>
      )}
      {ignored.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer">Ignored · {ignored.length}</summary>
          {ignored.map((i) => (
            <div key={i} className="flex items-center justify-between gap-2 border-b py-2 text-xs">
              <span>
                {rows[i].description} · {rows[i].date} · {formatCurrency(rows[i].amount)}
              </span>
              <Button
                disabled={busy}
                size="sm"
                variant="outline"
                onClick={() =>
                  run({ action: 'decide', batch: preview.batch, index: i, decision: 'restore' })
                }
              >
                Restore
              </Button>
            </div>
          ))}
        </details>
      )}
      {!details.length && !preview.changed && (
        <p role="status" className="text-sm">
          No activity left to review.
        </p>
      )}
      {!!details.length && (
        <>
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
                  {flag ? 'Needs review' : 'All'} · {flag ? count : details.length}
                </Button>
              ))}
            </div>
            {!sandbox && (
              <Button
                variant="outline"
                size="sm"
                disabled={busy || (!indices.length && !matched)}
                onClick={() => replaceSelection()}
              >
                Clear selection
              </Button>
            )}
            <span className="text-xs text-muted-foreground">
              {preview.pending} pending excluded ·{' '}
              {rows.filter((r) => !r.ignored && r.duplicate).length} possible duplicates
            </span>
          </div>
          {pairs.length > 0 && (
            <details open={pairs.length === 1} className="space-y-2">
              <summary className="cursor-pointer text-sm font-medium">
                Suggested card payments · {pairs.length}
                {confirmed.length > 0 && ` · ${confirmed.length} confirmed`}
              </summary>
              {pairs.map(([i, j]) => {
                const checking = rows[i],
                  card = rows[j]
                const checked = confirmed.includes(i)
                const enabled = selected[i] && selected[j]
                return (
                  <div
                    key={i}
                    className="flex flex-wrap items-center gap-3 rounded-xl border bg-muted/30 p-3 text-sm"
                  >
                    <label className="flex min-w-0 flex-1 basis-72 items-start gap-3">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={checked}
                        disabled={busy || !enabled}
                        onChange={(e) =>
                          setConfirmed(
                            e.target.checked ? [...confirmed, i] : confirmed.filter((v) => v !== i)
                          )
                        }
                      />
                      <span className="min-w-0 space-y-1">
                        <span className="block font-medium">
                          {sandbox ? 'Practice confirming' : 'Confirm'}{' '}
                          {formatCurrency(checking.amount)} card payment
                        </span>
                        <span className="block break-words text-xs text-muted-foreground">
                          Checking · {checking.date} · {checking.description}
                        </span>
                        <span className="block break-words text-xs text-muted-foreground">
                          Credit card · {card.date} · {card.description}
                        </span>
                        <span className="block text-xs">
                          {!enabled
                            ? 'Select both entries to link them.'
                            : checked
                              ? sandbox
                                ? 'Practice only · Excluded from spending and income.'
                                : 'Linked on import · No effect on spending or income.'
                              : 'Link both entries as one transfer. Purchases still count.'}
                        </span>
                      </span>
                    </label>
                    {!sandbox && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        aria-label={`Select only this pair · ${checking.date} · ${formatCurrency(checking.amount)}`}
                        onClick={() => replaceSelection([i, j])}
                      >
                        Select only this pair
                      </Button>
                    )}
                  </div>
                )
              })}
            </details>
          )}
          {sandbox && example && (
            <p role="status" className="text-sm font-medium">
              Example spending ·{' '}
              {formatCurrency(
                rows.reduce((sum, row, i) => sum + (linked.has(i) ? 0 : Math.max(0, row.amount)), 0)
              )}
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
                const classify = needsPurpose(row)
                const assign = kind === 'expense' || usesBudgetItem(row.purpose, row.amount)
                const name = row.merchant || row.description
                const picker = assign && (
                  <select
                    aria-label={'Budget item for ' + name}
                    className={cn(
                      'min-w-0 truncate rounded-lg border bg-background px-2 py-1.5 text-xs',
                      classify ? 'flex-1 basis-44' : 'w-full'
                    )}
                    value={itemIds[i]}
                    disabled={busy || !!matches[i] || !items.length}
                    onChange={(e) =>
                      run({
                        action: 'decide',
                        batch: preview.batch,
                        index: i,
                        decision: 'category',
                        itemId: e.target.value
                      })
                    }
                  >
                    <option value="">
                      {items.length ? 'Uncategorized' : 'No budget items this month'}
                    </option>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                )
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
                          disabled={
                            busy || !!matches[i] || linked.has(i) || (classify && !row.purpose)
                          }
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
                            {date} · {account} · {row.amount > 0 ? 'Money out' : 'Money in'}
                          </span>
                          {row.previous && (
                            <span className="block text-xs text-amber-700 dark:text-amber-300">
                              Reopened · Previously {row.previous.status} · {row.previous.date} ·{' '}
                              {formatCurrency(row.previous.amount)}
                            </span>
                          )}
                          {row.duplicate && (
                            <span className="text-xs text-amber-700 dark:text-amber-300">
                              {matches[i]
                                ? 'Match selected'
                                : 'Possible duplicate · ' + (row.duplicateReason ?? 'Check entry')}
                            </span>
                          )}
                        </span>
                      </button>
                      <div
                        className={
                          assign && !classify
                            ? 'order-last w-full sm:order-none sm:w-36'
                            : 'hidden sm:block sm:w-36'
                        }
                      >
                        {!classify && picker}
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
                          {linked.has(i)
                            ? 'Card payment · Linked'
                            : row.purpose
                              ? purposeLabels[row.purpose]
                              : classify
                                ? 'Review purpose'
                                : title}
                        </span>
                      </div>
                    </div>
                    {classify && !matches[i] && (
                      <div className="mt-2 space-y-1.5 text-xs">
                        <div className="flex flex-wrap gap-2">
                          <select
                            aria-label={'Purpose for ' + name}
                            disabled={busy}
                            className="min-w-0 flex-1 basis-44 rounded-lg border bg-background px-2 py-2"
                            value={row.purpose ?? ''}
                            onChange={(e) => {
                              const purpose = e.target.value as Purpose | ''
                              setSelected(selected.map((v, j) => (i === j ? false : v)))
                              setRemember(remember.map((v, j) => (i === j ? false : v)))
                              run({
                                action: 'decide',
                                batch: preview.batch,
                                index: i,
                                decision: 'purpose',
                                purpose
                              })
                            }}
                          >
                            <option value="">Choose purpose</option>
                            {purposeOptions(row.amount).map((p) => (
                              <option key={p} value={p}>
                                {purposeLabels[p]}
                                {row.suggestedPurpose === p ? ' · Suggested' : ''}
                              </option>
                            ))}
                          </select>
                          {picker}
                        </div>
                        <p className="text-muted-foreground">
                          {!row.purpose
                            ? row.suggestedPurpose
                              ? 'Suggested from your previous choice · ' +
                                purposeLabels[row.suggestedPurpose]
                              : 'Choose a purpose before selecting this entry.'
                            : row.purpose === 'transfer'
                              ? 'Moves money between your accounts. Excluded from spending and income.'
                              : assign && row.amount < 0
                                ? 'Choose the original item to reduce its spending this month.'
                                : assign
                                  ? 'Counts toward spending.'
                                  : 'Money received. Does not change planned income.'}
                        </p>
                        {row.purpose && !sandbox && selected[i] && purposeKey(row) && (
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              disabled={busy}
                              checked={remember[i]}
                              onChange={(e) =>
                                setRemember(
                                  remember.map((v, j) => (i === j ? e.target.checked : v))
                                )
                              }
                            />
                            Suggest this choice for the same description, account and direction
                          </label>
                        )}
                      </div>
                    )}
                    {expanded === i && (
                      <div className="mt-2 space-y-1 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                        {!example && !linked.has(i) && !matches[i] && (
                          <div className="flex items-center justify-between gap-2">
                            <span>
                              Hide from future syncs until restored or changed at the bank.
                            </span>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              onClick={() => {
                                setSelected(selected.map((v, j) => (j === i ? false : v)))
                                run({
                                  action: 'decide',
                                  batch: preview.batch,
                                  index: i,
                                  decision: 'ignore'
                                })
                              }}
                            >
                              Ignore
                            </Button>
                          </div>
                        )}
                        <p className="break-words">Bank description · {row.description}</p>
                        {!!row.candidates?.length && !sandbox && (
                          <label className="block">
                            Match an existing entry within three days for the same amount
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
                                  {c.description || 'Untitled'} · {c.date} ·{' '}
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
                                setRemember(
                                  remember.map((v, j) => (i === j ? e.target.checked : v))
                                )
                              }
                            />
                            Remember this budget item for {name}
                          </label>
                        )}
                        {row.savedItemId !== undefined && (
                          <p>Category saved for this transaction.</p>
                        )}
                        {row.savedItemId === undefined && row.suggestion && (
                          <p>
                            Suggested budget item ·{' '}
                            {items.find((item) => item.id === row.suggestion)?.name}
                          </p>
                        )}
                        {kind === 'payment' && !linked.has(i) && (
                          <p>
                            Confirm a suggested pair above or review it in Transactions after
                            import.
                          </p>
                        )}
                        {kind === 'transfer' && !row.purpose && (
                          <p>
                            Only choose an own-account transfer when both accounts belong to you.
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
                ? example
                  ? 'Changes here are for practice only.'
                  : 'Category choices are saved in Sandbox only.'
                : 'Category choices are saved for review. Import to update your budget.'}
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
                    confirmedPayments: confirmed,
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
        </>
      )}
    </div>
  )
}

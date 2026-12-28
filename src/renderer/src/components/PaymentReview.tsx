import { accountLabels } from '../../../shared/types'
import { useEffect, useState } from 'react'
import { ArrowLeftRight, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription
} from '@/components/ui/dialog'
import { formatCurrency, cn } from '@/lib/utils'
import type { Transaction, PaymentDecision } from '../../../shared/types'
import { postingWindowDays, looksLikePayment } from '../../../shared/cardPayments'

function Entry({ row }: { row: Transaction }) {
  return (
    <span className="block min-w-0 flex-1 text-left text-sm">
      <span className="flex flex-wrap items-baseline justify-between gap-2 font-medium">
        <span>{row.date.slice(0, 10)}</span>
        <span className="tabular-nums">
          {formatCurrency(Math.abs(row.amount))} {row.amount > 0 ? 'out' : 'in'}
        </span>
      </span>
      <span className="mt-1 block wrap-anywhere text-xs text-muted-foreground">
        {row.description || 'No description'}
        {row.accountId && ' · ' + accountLabels[row.accountId]}
        {row.card && ' · ' + row.card}
      </span>
    </span>
  )
}

export function PaymentReview({
  row,
  close,
  refresh
}: {
  row: Transaction
  close: () => void
  refresh: () => Promise<void>
}) {
  const [matches, setMatches] = useState<Transaction[]>()
  const [choice, setChoice] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const paired = !!row.transfer?.peerId
  useEffect(() => {
    let active = true
    window.api
      .paymentMatches(row.id)
      .then((rows) => {
        if (active) setMatches(rows)
      })
      .catch(() => {
        if (active)
          setError('Could not load matching transactions. Reopen this review to try again.')
      })
    return () => {
      active = false
    }
  }, [row.id])
  async function save(decision: PaymentDecision) {
    setBusy(true)
    try {
      await window.api.reviewPayment(
        row.id,
        decision,
        decision === 'transfer' && choice !== 'single' ? choice : undefined
      )
      await refresh()
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update payment.')
      setBusy(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!busy && !open) close()
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowLeftRight className="size-5 text-primary" />
            {row.purpose === 'transfer'
              ? 'Own-account transfer'
              : row.transfer
                ? 'Card payment'
                : 'Review card payment'}
          </DialogTitle>
          <DialogDescription>
            {row.transfer
              ? 'Excluded from spending and income. Undo restores the original treatment of all linked entries.'
              : 'Only confirm payments between your own accounts. Purchases, interest and fees stay in spending.'}
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-xl bg-muted p-4">
          <Entry row={row} />
        </div>
        {!matches && !error && <p role="status">Checking for matches…</p>}
        {matches &&
          row.purpose !== 'transfer' &&
          (paired ? (
            <>
              <p className="text-sm font-medium">Linked entry</p>
              {matches.map((tx) => (
                <Entry key={tx.id} row={tx} />
              ))}
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {matches.length
                  ? 'Select the other side only if it is the same payment.'
                  : 'No compatible entry for this amount within ' + postingWindowDays + ' days.'}
              </p>
              <div className="space-y-2">
                {matches.map((tx) => (
                  <button
                    key={tx.id}
                    aria-pressed={choice === tx.id}
                    onClick={() => setChoice(tx.id)}
                    className={cn(
                      'w-full rounded-xl border p-3 hover:bg-muted',
                      choice === tx.id && 'border-primary bg-primary/5'
                    )}
                  >
                    <Entry row={tx} />
                    <span className="mt-1 block text-left text-xs text-accent-foreground">
                      {tx.transfer
                        ? 'Already marked as a transfer'
                        : looksLikePayment(tx)
                          ? 'Payment wording and amount match'
                          : 'Amount and date match only'}
                    </span>
                  </button>
                ))}
                {!row.transfer && (
                  <Button
                    variant="outline"
                    aria-pressed={choice === 'single'}
                    className={cn(
                      'w-full justify-start',
                      choice === 'single' && 'border-primary bg-primary/5'
                    )}
                    onClick={() => setChoice('single')}
                  >
                    {choice === 'single' && <Check />}Mark this entry only
                  </Button>
                )}
              </div>
            </>
          ))}
        {error && (
          <p role="alert" className="text-sm text-rose-600">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {row.transfer || row.paymentDismissed ? (
            <Button variant="outline" disabled={busy} onClick={() => void save('undo')}>
              {row.transfer ? 'Undo transfer' : 'Restore suggestion'}
            </Button>
          ) : (
            <Button variant="ghost" disabled={busy} onClick={() => void save('dismiss')}>
              Not a transfer
            </Button>
          )}
          {!paired && row.purpose !== 'transfer' && (
            <Button disabled={!choice || busy} onClick={() => void save('transfer')}>
              {choice && choice !== 'single' ? 'Link both as transfer' : 'Confirm transfer'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

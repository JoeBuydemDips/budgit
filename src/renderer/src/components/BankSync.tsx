import { useState, useEffect } from 'react'
import { Landmark, RefreshCw } from 'lucide-react'
import type { BankRequest, BankState } from '../../../shared/bank'
import { BankReview, PaymentExample } from './BankReview'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from '@/components/ui/dialog'
import { formatMonth, parseMonthKey } from '@/lib/utils'

export function BankSync({
  month,
  count,
  onRefresh
}: {
  month: string
  count: number
  onRefresh: () => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [summary, setSummary] = useState<BankState>()
  useEffect(() => {
    if (open) return
    let active = true
    async function read() {
      try {
        const data = await window.api.bank({ action: 'summary', month })
        if (active) setSummary(data)
      } catch {
        if (active) setSummary(undefined)
      }
    }
    void read()
    const timer = setInterval(read, 15000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [month, count, open])

  const [state, setState] = useState<BankState>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [accounts, setAccounts] = useState<string[]>([])
  async function run(req: BankRequest) {
    setBusy(true)
    setError('')
    setConfirm(false)
    try {
      const next = await window.api.bank(req)
      if (req.action === 'decide' && next.error) {
        setError(next.error)
        return
      }
      setState(next)
      setAccounts(next.options?.filter((o) => o.selected).map((o) => o.key) ?? [])
      if (next.imported !== undefined) await onRefresh()
    } catch {
      setError('Open the packaged app to use bank sync.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    if (!open || !state?.checking) return
    const id = setTimeout(
      () =>
        void window.api
          .bank({ action: 'status' })
          .then(setState)
          .catch(() => setError('Check your connection.')),
      1500
    )
    return () => clearTimeout(id)
  }, [open, state])
  const preview = state?.preview
  const batch = preview?.batch
  useEffect(() => {
    if (!batch) return
    return () => {
      void window.api.bank({ action: 'closeReview', batch }).catch(() => undefined)
    }
  }, [batch])
  const sandbox = (state ?? summary)?.mode === 'sandbox'
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-3 py-2 text-xs">
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setOpen(true)
            void run({ action: 'status' })
          }}
        >
          <Landmark />
          {summary?.connected
            ? summary.mode === 'sandbox'
              ? 'Bank sync · Sandbox'
              : 'Capital One'
            : 'Bank sync'}
        </Button>
        {summary?.connected && (
          <>
            <span role="status" className="text-muted-foreground">
              {!summary.configured
                ? 'Configure Plaid in Settings'
                : summary.linking
                  ? 'Finish connecting'
                  : summary.checking
                    ? 'Syncing…'
                    : summary.health === 'renew'
                      ? 'Renew access'
                      : summary.health === 'choose'
                        ? 'Choose accounts'
                        : summary.health === 'attention'
                          ? 'Last sync failed'
                          : summary.lastSync
                            ? 'Checked ' +
                              new Date(summary.lastSync).toLocaleString(undefined, {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit'
                              })
                            : 'Ready to sync'}
              {summary.automatic ? ' · Hourly' : ''}
            </span>
            {summary.configured &&
              !summary.linking &&
              summary.health !== 'renew' &&
              summary.health !== 'choose' && (
                <div className="ml-auto flex items-center gap-2">
                  {summary.health === 'ready' && (!!summary.waiting || !!summary.changed) && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy || summary.checking}
                      onClick={() => {
                        setOpen(true)
                        void run({ action: 'preview', month, cached: true })
                      }}
                    >
                      <span aria-live="polite">
                        {summary.waiting} to review
                        {summary.changed ? ' · ' + summary.changed + ' changed' : ''}
                      </span>
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || summary.checking}
                    onClick={() => {
                      setOpen(true)
                      void run({ action: 'preview', month })
                    }}
                  >
                    <RefreshCw className={summary.checking ? 'animate-spin' : ''} />
                    Sync now
                  </Button>
                </div>
              )}
          </>
        )}
      </div>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) {
            setOpen(v)
            setState(undefined)
            setConfirm(false)
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Bank sync {state && (sandbox ? '· Sandbox' : '· Live')}</DialogTitle>
            <DialogDescription>
              {sandbox
                ? 'Simulated accounts · Nothing is saved to your budget.'
                : 'Review posted activity for ' +
                  formatMonth(parseMonthKey(month)) +
                  '. Only selected rows are added.'}
            </DialogDescription>
          </DialogHeader>
          {state && sandbox && !preview && !state.options && !state.linking && (
            <PaymentExample key={month} month={month} />
          )}
          {state && !state.configured && (
            <div className="space-y-2 text-sm">
              <p>
                Set up Plaid for this Mac to connect. CSV import and manual entry still work
                offline.
              </p>
              <p className="text-muted-foreground">
                In Settings → Bank sync, save your Plaid client ID and{' '}
                {sandbox ? 'Sandbox' : 'Production'} secret.
              </p>
            </div>
          )}
          {state?.configured && (!state.connected || state.linking) && (
            <>
              <p className="text-sm">
                {state.linking
                  ? 'Complete Plaid Link in your browser, then return here.'
                  : 'Choose one checking account and one credit card in Plaid Link. Budgit requests transaction access only.'}
              </p>
              {state.linking ? (
                <div className="flex gap-2">
                  <Button disabled={busy} onClick={() => run({ action: 'finish' })}>
                    Check connection
                  </Button>
                  <Button disabled={busy} variant="ghost" onClick={() => run({ action: 'cancel' })}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button disabled={busy} onClick={() => run({ action: 'connect' })}>
                  {sandbox ? 'Open Plaid Sandbox' : 'Connect Capital One with Plaid'}
                </Button>
              )}
            </>
          )}
          {state?.connected && state.configured && !state.linking && (
            <>
              <div className="flex flex-wrap gap-3 items-center justify-between">
                <div className="text-sm">
                  <p className="flex items-center gap-2 font-medium">
                    <span
                      className={
                        state.health === 'ready'
                          ? 'size-2 rounded-full bg-emerald-500'
                          : 'size-2 rounded-full bg-amber-500'
                      }
                    />
                    {state.checking
                      ? 'Checking activity…'
                      : state.health === 'choose'
                        ? 'Choose accounts to continue'
                        : state.health === 'renew'
                          ? 'Renew access to continue'
                          : state.health === 'attention'
                            ? 'Last check failed'
                            : 'Connected'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {state.lastSync
                      ? 'Last checked · ' +
                        new Date(state.lastSync).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit'
                        })
                      : 'No completed sync yet'}
                    {state.automatic ? ' · Hourly' : ''}
                  </p>
                </div>
                {!state.options && !preview && (
                  <Button
                    disabled={busy || state.checking}
                    onClick={() =>
                      run(
                        state.health === 'choose'
                          ? { action: 'accounts' }
                          : state.health === 'renew'
                            ? { action: 'renew' }
                            : { action: 'preview', month }
                      )
                    }
                  >
                    {state.health === 'choose'
                      ? 'Choose accounts'
                      : state.health === 'renew'
                        ? 'Renew access'
                        : 'Check ' + formatMonth(parseMonthKey(month))}
                  </Button>
                )}
              </div>
              {state.bankUpdated && (
                <p className="text-xs text-muted-foreground">
                  Last bank update reported by Plaid ·{' '}
                  {new Date(state.bankUpdated).toLocaleString()}
                </p>
              )}
              {state.refresh && (
                <p role="status" className="text-xs">
                  {state.refresh === 'requested'
                    ? 'Bank refresh requested. Sync again in a few minutes to check for new activity.'
                    : state.refresh === 'recent'
                      ? 'Refresh already requested in the last five minutes. Showing available activity.'
                      : 'Direct refresh unavailable. Showing the latest activity from Plaid.'}
                </p>
              )}
              {state.options ? (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-semibold">Choose accounts to sync</h3>
                    <p className="text-sm text-muted-foreground">
                      Select up to one of each from your existing connection. Previously imported
                      transactions stay in your budget.
                    </p>
                  </div>
                  {(['checking', 'credit card'] as const).map((kind) => {
                    const options = state.options?.filter((o) => o.kind === kind) ?? []
                    if (!options.length) return null
                    return (
                      <label className="block space-y-1 text-sm" key={kind}>
                        <span>{kind === 'checking' ? 'Checking' : 'Credit card'}</span>
                        <select
                          className="block w-full rounded-lg border bg-background p-2"
                          disabled={busy}
                          value={options.find((o) => accounts.includes(o.key))?.key ?? ''}
                          onChange={(e) => {
                            const key = e.target.value
                            setAccounts((old) => [
                              ...old.filter((k) => !options.some((o) => o.key === k)),
                              ...(key ? [key] : [])
                            ])
                          }}
                        >
                          <option value="">Skip this type</option>
                          {options.map((o) => (
                            <option key={o.key} value={o.key}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )
                  })}
                  <div className="flex gap-2">
                    <Button
                      disabled={busy || !accounts.length}
                      onClick={() => run({ action: 'preview', month, accounts })}
                    >
                      Save and check {formatMonth(parseMonthKey(month))}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => run({ action: 'status' })}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : null}
              {preview && (
                <BankReview
                  key={preview.batch}
                  preview={preview}
                  sandbox={sandbox}
                  busy={busy}
                  run={run}
                />
              )}
              {!state.options && !preview && (
                <details className="border-t pt-3 text-sm">
                  <summary className="cursor-pointer text-muted-foreground">
                    Manage connection
                  </summary>
                  {!preview && state.health === 'ready' && (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs text-muted-foreground">
                        Sync now checks available Plaid activity. A direct bank refresh can take a
                        few minutes and may incur Plaid fees in Live mode.
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || state.checking}
                        onClick={() => run({ action: 'preview', month, refresh: true })}
                      >
                        Request bank refresh
                      </Button>
                    </div>
                  )}
                  <label className="mt-3 flex gap-2">
                    <input
                      type="checkbox"
                      checked={state.automatic}
                      disabled={busy || state.checking}
                      onChange={(e) => run({ action: 'automatic', enabled: e.target.checked })}
                    />
                    Check hourly while Budgit is open
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={busy || state.checking}
                      variant="outline"
                      onClick={() => run({ action: 'accounts' })}
                    >
                      Choose accounts
                    </Button>
                    <Button
                      size="sm"
                      disabled={busy || state.checking}
                      variant="outline"
                      onClick={() => run({ action: 'renew' })}
                    >
                      Renew access
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy || state.checking}
                      onClick={() => setConfirm(!confirm)}
                    >
                      {confirm ? 'Cancel' : 'Disconnect'}
                    </Button>
                  </div>
                  {confirm && (
                    <div className="text-sm space-y-2">
                      <p>
                        Revoke Plaid access? Imported rows stay in Budgit. Disconnecting does not
                        restore a Trial slot. Use Renew access to keep your connection.
                      </p>
                      <Button
                        variant="destructive"
                        disabled={busy}
                        onClick={() => run({ action: 'disconnect' })}
                      >
                        Revoke access
                      </Button>
                    </div>
                  )}
                </details>
              )}
              {state.imported !== undefined && (
                <p role="status">
                  {state.imported} imported · {state.matched ?? 0} matched ·{' '}
                  {state.paymentCount ?? 0} payments linked. Review or undo links in Transactions.
                </p>
              )}
            </>
          )}
          {busy && <p role="status">Updating…</p>}
          {(error || state?.error) && (
            <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {error || state?.error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

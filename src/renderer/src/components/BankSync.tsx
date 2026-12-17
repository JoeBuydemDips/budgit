import { useState, useEffect } from 'react'
import { Landmark } from 'lucide-react'
import type { BankRequest, BankState } from '../../../shared/bank'
import { accountLabels } from '../../../shared/types'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from '@/components/ui/dialog'
import { formatCurrency, formatMonth, parseMonthKey } from '@/lib/utils'

export function BankSync({ month, onRefresh }: { month: string; onRefresh: () => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<BankState>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [accounts, setAccounts] = useState<string[]>([])
  const [selection, setSelection] = useState<number[]>([])
  async function run(req: BankRequest) {
    setBusy(true)
    setError('')
    setConfirm(false)
    try {
      const next = await window.api.bank(req)
      setState(next)
      setAccounts(next.options?.filter((o) => o.selected).map((o) => o.key) ?? [])
      setSelection(next.preview?.rows.flatMap((row, i) => (row.duplicate ? [] : [i])) ?? [])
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
  const sandbox = state?.mode === 'sandbox'
  const label = (id: keyof typeof accountLabels) =>
    sandbox
      ? id === 'capital-one-credit'
        ? 'Test credit card'
        : 'Test checking'
      : accountLabels[id]
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setOpen(true)
          void run({ action: 'status' })
        }}
      >
        <Landmark />
        Bank sync
      </Button>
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
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Bank sync {state && (sandbox ? '· Sandbox' : '· Live')}</DialogTitle>
            <DialogDescription>
              {sandbox
                ? 'Test with simulated accounts. These rows cannot be saved to your budget.'
                : 'Review posted activity for ' +
                  formatMonth(parseMonthKey(month)) +
                  '. Only selected rows are added.'}
            </DialogDescription>
          </DialogHeader>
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
              <div className="rounded-xl bg-muted p-3 text-sm">
                <p className="font-medium">
                  {state.checking
                    ? 'Checking for activity…'
                    : state.health === 'choose'
                      ? 'Choose accounts to continue'
                      : state.health === 'renew'
                        ? 'Renew access to continue'
                        : state.health === 'attention'
                          ? 'Last check failed'
                          : state.health === 'ready'
                            ? 'Connected'
                            : 'Connected · Awaiting first check'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {state.lastSync
                    ? 'Last successful sync · ' + new Date(state.lastSync).toLocaleString()
                    : 'No completed sync yet'}
                </p>
                <label className="mt-3 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={state.automatic}
                    disabled={busy || state.checking}
                    onChange={(e) => run({ action: 'automatic', enabled: e.target.checked })}
                  />
                  Check hourly while Budgit is open
                </label>
              </div>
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
              ) : (
                <div className="flex flex-wrap gap-2 justify-between">
                  <Button
                    disabled={busy || state.checking}
                    onClick={() => run({ action: 'preview', month })}
                  >
                    Check {formatMonth(parseMonthKey(month))}
                  </Button>
                  <Button
                    disabled={busy || state.checking}
                    variant="outline"
                    onClick={() => run({ action: 'renew' })}
                  >
                    Renew access
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy || state.checking}
                    onClick={() => setConfirm(!confirm)}
                  >
                    {confirm ? 'Cancel' : 'Disconnect'}
                  </Button>
                  <Button
                    size="sm"
                    className="px-0"
                    variant="link"
                    disabled={busy || state.checking}
                    onClick={() => run({ action: 'accounts' })}
                  >
                    Choose accounts
                  </Button>
                </div>
              )}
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
              {preview && (
                <>
                  <p className="text-sm">
                    {preview.accounts.map(label).join(' · ')}
                    <br />
                    {preview.rows.length} new · {preview.pending} pending excluded ·{' '}
                    {preview.rows.filter((r) => r.duplicate).length} possible duplicates
                  </p>
                  {preview.changed > 0 && (
                    <p role="alert">
                      {preview.changed} saved entries changed or were removed at the bank. Review
                      them manually in Transactions.
                    </p>
                  )}
                  {preview.rows.length === 0 ? (
                    <p className="text-sm">
                      No new posted activity available. A new connection may need a few minutes.
                    </p>
                  ) : (
                    <>
                      <div className="max-h-64 overflow-y-auto divide-y">
                        {preview.rows.map((row, i) => (
                          <label key={i} className="flex gap-3 items-center py-3 text-sm">
                            {!sandbox && (
                              <input
                                type="checkbox"
                                disabled={busy}
                                checked={selection.includes(i)}
                                onChange={(e) =>
                                  setSelection(
                                    e.target.checked
                                      ? [...selection, i]
                                      : selection.filter((x) => x !== i)
                                  )
                                }
                              />
                            )}
                            <span className="flex-1 min-w-0 break-words">
                              {row.description}
                              <span className="block text-xs text-muted-foreground">
                                {row.date} · {label(row.accountId)}
                              </span>
                              {row.duplicate && (
                                <span className="text-xs text-amber-600">Possible duplicate</span>
                              )}
                            </span>
                            <span className="tabular-nums">
                              {formatCurrency(Math.abs(row.amount))} {row.amount > 0 ? 'out' : 'in'}
                            </span>
                          </label>
                        ))}
                      </div>
                      {!sandbox && (
                        <>
                          <p className="text-sm text-muted-foreground">
                            New rows start uncategorized. Check possible duplicates before selecting
                            them. Review card payments after import.
                          </p>
                          <Button
                            disabled={busy || !selection.length}
                            onClick={() =>
                              run({ action: 'save', batch: preview.batch, indices: selection })
                            }
                          >
                            Import {selection.length} selected
                          </Button>
                        </>
                      )}
                    </>
                  )}
                </>
              )}
              {state.imported !== undefined && (
                <p role="status">{state.imported} imported. Review payments in Transactions.</p>
              )}
            </>
          )}
          {busy && <p role="status">Checking connection…</p>}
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

import { useEffect, useState } from 'react'
import { Landmark } from 'lucide-react'
import type { BankState, BankRequest } from '../../../shared/bank'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'

export function BankSettingsCard() {
  const [state, setState] = useState<BankState>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(false)
  const [forget, setForget] = useState(false)
  async function request(req: BankRequest) {
    setBusy(true)
    setMessage('')
    try {
      const result = await window.api.bank(req)
      setState(result)
      if (result.error) {
        setMessage(result.error)
        return
      }
      setEditing(false)
      setForget(false)
      if (req.action === 'configure')
        setMessage('Saved on this Mac. Open Transactions → Bank sync to continue.')
      if (req.action === 'forget') setMessage('Credentials removed. Automatic checks are off.')
    } catch {
      setMessage('Bank setup is available in the packaged desktop app.')
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    void request({ action: 'status' })
  }, [])
  const live = state?.mode === 'production'
  const disabled = busy || state?.linking
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Landmark className="size-5 text-primary" />
          <div>
            <CardTitle>Bank sync</CardTitle>
            <CardDescription>
              Manage Plaid access for this Mac. Use developer credentials, never your bank password.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {state && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 rounded-xl bg-muted p-1">
                {(['sandbox', 'production'] as const).map((mode) => (
                  <Button
                    key={mode}
                    size="sm"
                    aria-pressed={mode === state.mode}
                    variant={mode === state.mode ? 'default' : 'ghost'}
                    disabled={disabled || (mode === 'production' && state.sandboxOnly)}
                    onClick={() => {
                      if (mode !== state.mode) void request({ action: 'mode', mode })
                    }}
                  >
                    {mode === 'sandbox' ? 'Sandbox' : 'Live'}
                  </Button>
                ))}
              </div>
              <span className="text-sm text-muted-foreground">
                {state.remembered
                  ? 'Credentials saved'
                  : state.configured
                    ? 'Session only'
                    : 'Setup needed'}
                {state.connected ? ' · Linked' : ''}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              {live
                ? 'Live uses real accounts. Saving credentials does not link a bank.'
                : 'Sandbox uses simulated accounts. ' +
                  (state.sandboxOnly ? 'Live is disabled in this preview.' : '')}
            </p>
            {state.linking ? (
              <p className="text-sm">
                Finish or cancel the pending connection in Transactions → Bank sync.
              </p>
            ) : state.remembered && !editing ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setEditing(true)
                    setForget(false)
                  }}
                >
                  Replace credentials
                </Button>
                <Button
                  size="sm"
                  variant={forget ? 'destructive' : 'ghost'}
                  disabled={busy}
                  onClick={() => (forget ? request({ action: 'forget' }) : setForget(true))}
                >
                  {forget ? 'Confirm removal' : 'Remove credentials'}
                </Button>
                {forget && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setForget(false)}>
                      Cancel
                    </Button>
                    <p className="w-full text-sm">
                      This pauses sync and keeps your bank connection. To revoke access, disconnect
                      in Transactions first.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <form
                key={state.mode}
                className="space-y-3"
                autoComplete="off"
                onSubmit={(event) => {
                  event.preventDefault()
                  const form = event.currentTarget
                  const fields = new FormData(form)
                  void request({
                    action: 'configure',
                    mode: state.mode,
                    clientId: String(fields.get('client')),
                    secret: String(fields.get('secret'))
                  })
                  form.reset()
                }}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  {(['client', 'secret'] as const).map((key) => (
                    <div className="space-y-2" key={key}>
                      <Label htmlFor={'plaid-' + key}>
                        {key === 'client'
                          ? 'Plaid client ID'
                          : live
                            ? 'Production secret'
                            : 'Sandbox secret'}
                      </Label>
                      <Input
                        id={'plaid-' + key}
                        name={key}
                        type="password"
                        autoComplete="new-password"
                        spellCheck={false}
                        required
                        minLength={8}
                        maxLength={256}
                        disabled={disabled}
                      />
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Encrypted on this Mac. Saved values are never displayed.
                </p>
                <Button disabled={disabled} type="submit">
                  Save credentials
                </Button>
                {editing && (
                  <Button
                    disabled={busy}
                    type="button"
                    variant="ghost"
                    onClick={() => setEditing(false)}
                  >
                    Cancel
                  </Button>
                )}
              </form>
            )}
          </>
        )}
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
      </CardContent>
    </Card>
  )
}

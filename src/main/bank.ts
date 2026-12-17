import { app, ipcMain, safeStorage, shell } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { BankRequest, BankState } from '../shared/bank'
import { BankError, readMonth, type Post } from './plaid'
import { getTransactions, importTransactions } from './store'

export function registerBank() {
  const live =
    process.env.BUDGIT_PLAID_ENV === 'production' && !app.commandLine.hasSwitch('user-data-dir')
  const mode = live ? 'production' : 'sandbox'
  const client_id = process.env.PLAID_CLIENT_ID
  const secret = live ? process.env.PLAID_PRODUCTION_SECRET : process.env.PLAID_SANDBOX_SECRET
  // Do not pass private process configuration down to new renderer processes.
  delete process.env.PLAID_SANDBOX_SECRET
  delete process.env.PLAID_PRODUCTION_SECRET
  delete process.env.PLAID_CLIENT_ID
  const file = join(app.getPath('userData'), 'plaid-' + mode + '.bin')
  const configured = Boolean(client_id && secret)
  let link: string | undefined
  let review: (Awaited<ReturnType<typeof readMonth>> & { batch: string }) | undefined
  let busy = false
  const state = (): BankState => ({
    mode,
    configured,
    connected: existsSync(file),
    linking: Boolean(link)
  })
  const post: Post = async (path, body) => {
    const response = await fetch('https://' + mode + '.plaid.com' + path, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id, secret, ...body }),
      signal: AbortSignal.timeout(30000)
    })
    const data = await response.json()
    if (!response.ok) {
      const code = String(data.error_code || '')
      throw new BankError(
        'Plaid request failed. ' +
          (/^[A-Z_]{2,70}$/.test(code) ? code : 'Check your connection and credentials.')
      )
    }
    return data
  }
  const token = () => safeStorage.decryptString(readFileSync(file))
  async function handle(req: BankRequest): Promise<BankState> {
    if (req.action === 'status') return state()
    if (req.action === 'cancel') {
      link = undefined
      review = undefined
      return state()
    }
    if (!configured) throw new BankError('Configure your Plaid credentials first.')
    if (
      !safeStorage.isEncryptionAvailable() ||
      (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')
    )
      throw new BankError('Unlock your secure system keychain first.')
    if (req.action === 'connect' && !existsSync(file) && !link) {
      const result = await post<{ link_token: string; hosted_link_url: string }>(
        '/link/token/create',
        {
          client_name: 'Budgit',
          user: { client_user_id: randomUUID() },
          products: ['transactions'],
          country_codes: ['US'],
          language: 'en',
          hosted_link: {},
          transactions: { days_requested: 90 },
          account_filters: {
            depository: { account_subtypes: ['checking'] },
            credit: { account_subtypes: ['credit card'] }
          }
        }
      )
      const url = new URL(result.hosted_link_url)
      if (
        url.origin !== 'https://secure.plaid.com' ||
        !url.pathname.startsWith('/hl/') ||
        url.username ||
        url.password
      )
        throw new BankError('Unexpected Plaid link.')
      await shell.openExternal(url.href)
      link = result.link_token
    } else if (req.action === 'finish' && link && !existsSync(file)) {
      const data = await post<{
        link_sessions: { results?: { item_add_results?: { public_token: string }[] } }[]
      }>('/link/token/get', { link_token: link })
      const public_token = data.link_sessions.flatMap((s) => s.results?.item_add_results ?? [])[0]
        ?.public_token
      if (!public_token) throw new BankError('Finish the browser step, then check again.')
      const result = await post<{ access_token: string }>('/item/public_token/exchange', {
        public_token
      })
      link = undefined
      try {
        writeFileSync(file, safeStorage.encryptString(result.access_token), {
          mode: 0o600,
          flag: 'wx'
        })
      } catch {
        await post('/item/remove', { access_token: result.access_token })
        throw new BankError('Could not save this connection. Please reconnect.')
      }
    } else if (req.action === 'disconnect' && existsSync(file)) {
      review = undefined
      await post('/item/remove', { access_token: token() })
      unlinkSync(file)
    } else if (req.action === 'preview' && existsSync(file)) {
      review = undefined
      const data = await readMonth(post, token(), req.month, getTransactions(), live)
      const batch = randomUUID()
      review = { ...data, batch }
      return {
        ...state(),
        preview: {
          ...data,
          batch,
          rows: data.rows.map(({ amount, description, accountId, date, duplicate }) => ({
            amount,
            description,
            accountId,
            date,
            duplicate
          }))
        }
      }
    } else if (
      req.action === 'save' &&
      live &&
      existsSync(file) &&
      review &&
      req.batch === review.batch
    ) {
      const selected = new Set(req.indices)
      const rows = review.rows.filter((_, i) => selected.has(i))
      if (!rows.length || rows.length !== selected.size)
        throw new BankError('Review the selection again.')
      review = undefined
      const result = importTransactions(
        rows,
        undefined,
        rows.map((row) => ({ include: true, itemId: '', duplicate: row.duplicate }))
      )
      return { ...state(), imported: result.imported }
    } else throw new BankError('Reopen bank sync to refresh your connection.')
    return state()
  }
  ipcMain.handle('bank:request', async (event, req: BankRequest) => {
    const frame = event.senderFrame
    const expected = pathToFileURL(join(__dirname, '../renderer/index.html')).href
    if (!frame || frame !== event.sender.mainFrame || frame.url.split('#')[0] !== expected)
      throw new Error('Bank sync requires the packaged app.')
    if (busy) return { ...state(), error: 'Another sync is in progress.' }
    busy = true
    try {
      return await handle(req)
    } catch (e) {
      return {
        ...state(),
        error:
          e instanceof BankError
            ? e.message
            : 'Bank sync failed. Check your connection and keychain, then try again.'
      }
    } finally {
      busy = false
    }
  })
}

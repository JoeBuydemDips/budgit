import { app, ipcMain, safeStorage, shell } from 'electron'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Transaction } from '../shared/types'
import type { BankRequest, BankState } from '../shared/bank'
import { encryptedFile, requireKeychain, type BankSettings } from './bankVault'
import {
  canReconcile,
  ChooseAccounts,
  BankError,
  reviewMonth,
  syncActivity,
  type BankCache,
  type Post
} from './plaid'
import {
  bankPaymentPairs,
  bankKind,
  suggestItem,
  displayMerchant,
  needsPurpose,
  purposeKey,
  purposeOptions,
  usesBudgetItem
} from '../shared/bankReview'
import { getBudgetCategories, getBudgetDisplayItems } from '../shared/budgetCategories'
import {
  getBankDecisions,
  saveBankDecisions,
  getBudgetByMonth,
  getItems,
  getLearnedMappings,
  getTransactions,
  importTransactions
} from './store'

function reviewItems(month: string, live: boolean) {
  const budget = getBudgetByMonth(month)
  const items = getBudgetDisplayItems(budget, getItems())
  const active = new Set(
    getBudgetCategories(budget, items)
      .filter((g) => !g.archived)
      .flatMap((g) => g.itemIds)
  )
  return items.filter(
    (item) => item.name !== 'Uncategorized' && (active.has(item.id) || (!budget && !live))
  )
}

export function registerBank() {
  const dir = app.getPath('userData')
  const sandboxOnly = app.commandLine.hasSwitch('user-data-dir')
  const modeFile = join(dir, 'plaid-mode')
  const env = process.env.BUDGIT_PLAID_ENV
  let live =
    !sandboxOnly &&
    (env
      ? env === 'production'
      : existsSync(modeFile)
        ? readFileSync(modeFile, 'utf8') === 'production'
        : existsSync(join(dir, 'plaid-production.bin')))
  let mode: BankState['mode'] = live ? 'production' : 'sandbox'
  const client_id = process.env.PLAID_CLIENT_ID
  const secret = live ? process.env.PLAID_PRODUCTION_SECRET : process.env.PLAID_SANDBOX_SECRET
  let credentials = client_id && secret ? { client_id, secret } : undefined
  // Do not pass private process configuration down to new renderer processes.
  delete process.env.PLAID_SANDBOX_SECRET
  delete process.env.PLAID_PRODUCTION_SECRET
  delete process.env.PLAID_CLIENT_ID
  let file = join(app.getPath('userData'), 'plaid-' + mode + '.bin')
  let settings = encryptedFile<BankSettings>(join(dir, 'plaid-' + mode + '.settings'))
  let cacheFile = encryptedFile<BankCache>(join(dir, 'plaid-' + mode + '.activity'))
  let config: BankSettings = { user: randomUUID(), automatic: false, health: 'idle' }
  let cache: BankCache | undefined
  let loaded = false
  function load(): void {
    if (loaded) return
    config = settings.read() ?? config
    credentials ??= config.credentials
    if (existsSync(file)) {
      // The cache can be rebuilt from Plaid. Losing it must not trap a working access token.
      try {
        cache = cacheFile.read()
      } catch {
        cache = undefined
        config.health = 'attention'
      }
    }
    loaded = true
  }
  function update(change: Partial<BankSettings>): void {
    const next = { ...config, ...change }
    settings.write(next)
    config = next
  }
  const decisionKey = (row: import('../shared/bank').BankRow & { bankRef: string }) =>
    JSON.stringify([
      row.bankRef,
      row.amount,
      row.date,
      row.description,
      row.accountId,
      row.merchant
    ])
  const savedPurpose = (row: import('../shared/bank').BankRow & { bankRef: string }) =>
    needsPurpose(row) ? config.purposes?.[decisionKey(row)] : undefined
  const decisions = () => (live ? getBankDecisions() : (config.sandboxDecisions ?? {}))
  let review: (ReturnType<typeof reviewMonth> & { batch: string; month: string }) | undefined
  let reviewStarted = 0
  let busy = false
  let checking = false
  let nextCheck = 0
  const state = (): BankState => ({
    mode,
    sandboxOnly,
    configured: Boolean(credentials),
    connected: existsSync(file),
    linking: Boolean(config.link),
    remembered: Boolean(config.credentials),
    automatic: config.automatic,
    lastSync: cache?.checkedAt,
    bankUpdated: cache?.bankUpdated,
    health: config.health,
    checking
  })
  const post: Post = async (path, body) => {
    const response = await fetch('https://' + mode + '.plaid.com' + path, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...credentials, ...body }),
      signal: AbortSignal.timeout(30000)
    })
    const data = await response.json()
    if (!response.ok) {
      const code = String(data.error_code || '')
      if (
        code === 'ITEM_LOGIN_REQUIRED' ||
        code === 'ITEM_LOCKED' ||
        code === 'PENDING_EXPIRATION'
      ) {
        update({ health: 'renew' })
        throw new BankError('Your bank needs you to renew access.')
      }
      throw new BankError(
        'Plaid request failed. ' +
          (/^[A-Z_]{2,70}$/.test(code) ? code : 'Check your connection and credentials.'),
        code
      )
    }
    return data
  }
  const token = () => safeStorage.decryptString(readFileSync(file))
  async function sync(
    selection?: string[] | 'choose',
    manual?: { result?: BankState['refresh'] }
  ): Promise<void> {
    checking = true
    nextCheck = Date.now() + 60 * 60 * 1000
    try {
      const access_token = token()
      const next = await syncActivity(post, access_token, live, cache, selection, manual)
      try {
        const info = await post<{
          status?: { transactions?: { last_successful_update?: string } }
        }>('/item/get', { access_token })
        const stamp = info.status?.transactions?.last_successful_update
        if (stamp && Number.isFinite(Date.parse(stamp))) next.bankUpdated = stamp
      } catch (e) {
        if (config.health === 'renew') throw e
      }
      cacheFile.write(next)
      cache = next
      review = undefined
      update({ health: 'ready' })
    } catch (e) {
      if (e instanceof ChooseAccounts) {
        if (selection !== 'choose') update({ health: 'choose' })
      } else if (config.health !== 'renew') update({ health: 'attention' })
      throw e
    } finally {
      checking = false
    }
  }
  async function handle(req: BankRequest): Promise<BankState> {
    load()
    if (req.action === 'status') return state()
    if (req.action === 'closeReview') {
      if (review?.batch === req.batch) review = undefined
      return state()
    }
    if (req.action === 'summary') {
      if (!cache || !credentials || !existsSync(file)) return state()
      const data = reviewMonth(cache, req.month, getTransactions(), decisions())
      return {
        ...state(),
        waiting: data.rows.filter((r) => !r.ignored).length,
        changed: data.changed
      }
    }
    if (req.action === 'cancel') {
      update({ link: undefined })
      review = undefined
      return state()
    }
    if (req.action === 'mode') {
      if (sandboxOnly || config.link || !['sandbox', 'production'].includes(req.mode))
        throw new BankError('Cannot switch environments here.')
      writeFileSync(modeFile, req.mode, { mode: 0o600 })
      nextCheck = 0
      mode = req.mode
      live = mode === 'production'
      file = join(dir, 'plaid-' + mode + '.bin')
      settings = encryptedFile<BankSettings>(join(dir, 'plaid-' + mode + '.settings'))
      cacheFile = encryptedFile<BankCache>(join(dir, 'plaid-' + mode + '.activity'))
      credentials = undefined
      cache = undefined
      review = undefined
      loaded = false
      config = { user: randomUUID(), automatic: false, health: 'idle' }
      load()
      return state()
    }
    if (req.action === 'configure') {
      if (req.mode !== mode || config.link)
        throw new BankError(
          'Check the selected environment and finish any pending connection first.'
        )
      const next = { client_id: req.clientId.trim(), secret: req.secret.trim() }
      if (![next.client_id, next.secret].every((value) => /^\S{8,256}$/.test(value)))
        throw new BankError('Enter a valid Plaid client ID and secret.')
      if (existsSync(file)) {
        const original = credentials
        credentials = next
        try {
          await post('/item/get', { access_token: token() })
        } finally {
          credentials = original
        }
      }
      update({ credentials: next })
      credentials = next
      return state()
    }
    if (req.action === 'forget') {
      if (config.link) throw new BankError('Finish or cancel linking first.')
      update({ credentials: undefined, automatic: false })
      credentials = undefined
      review = undefined
      return state()
    }
    if (!credentials) throw new BankError('Configure your Plaid credentials first.')
    requireKeychain()
    const link = config.link
    if (req.action === 'automatic' && existsSync(file)) {
      update({ automatic: req.enabled })
      if (req.enabled) await sync()
    } else if (
      (req.action === 'connect' || req.action === 'renew') &&
      !link &&
      existsSync(file) === (req.action === 'renew')
    ) {
      const renew = req.action === 'renew'
      if (!renew) cacheFile.clear()
      const result = await post<{ link_token: string; hosted_link_url: string }>(
        '/link/token/create',
        {
          client_name: 'Budgit',
          user: { client_user_id: config.user },
          country_codes: ['US'],
          language: 'en',
          hosted_link: {},
          ...(renew
            ? { access_token: token() }
            : {
                products: ['transactions'],
                transactions: { days_requested: 90 },
                account_filters: {
                  depository: { account_subtypes: ['checking'] },
                  credit: { account_subtypes: ['credit card'] }
                }
              })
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
      update({ link: { token: result.link_token, renew } })
      await shell.openExternal(url.href)
    } else if (req.action === 'finish' && link && existsSync(file) === link.renew) {
      const data = await post<{
        link_sessions: {
          finished_at?: string
          events?: { event_name: string }[]
          results?: { item_add_results?: { public_token: string }[] }
        }[]
      }>('/link/token/get', { link_token: link.token })
      if (link.renew) {
        const done = data.link_sessions.some(
          (session) =>
            session.finished_at && session.events?.some((e) => e.event_name === 'HANDOFF')
        )
        if (!done) throw new BankError('Complete the renewal in the browser, then check again.')
        const { item } = await post<{ item: { error?: unknown } }>('/item/get', {
          access_token: token()
        })
        if (item.error)
          throw new BankError('The bank still requires attention. Try renewing again.')
        update({ link: undefined, health: 'idle' })
        await sync()
        return state()
      }
      const public_token = data.link_sessions.flatMap((s) => s.results?.item_add_results ?? [])[0]
        ?.public_token
      if (!public_token) throw new BankError('Finish the browser step, then check again.')
      const result = await post<{ access_token: string }>('/item/public_token/exchange', {
        public_token
      })

      try {
        writeFileSync(file, safeStorage.encryptString(result.access_token), {
          mode: 0o600,
          flag: 'wx'
        })
      } catch {
        await post('/item/remove', { access_token: result.access_token })
        throw new BankError('Could not save this connection. Please reconnect.')
      }
      cache = undefined
      update({ link: undefined, health: 'idle' })
    } else if (req.action === 'disconnect' && existsSync(file)) {
      review = undefined
      await post('/item/remove', { access_token: token() })
      unlinkSync(file)
      cache = undefined
      cacheFile.clear()
      update({
        automatic: false,
        link: undefined,
        health: 'idle',
        reviewItems: undefined,
        purposes: undefined
      })
    } else if (req.action === 'accounts' && existsSync(file)) {
      review = undefined
      await sync('choose')
    } else if ((req.action === 'preview' || req.action === 'decide') && existsSync(file)) {
      const manual =
        req.action === 'preview' && req.refresh
          ? ({} as { result?: BankState['refresh'] })
          : undefined
      let month: string
      let batch: string
      if (req.action === 'preview') {
        review = undefined
        month = req.month
        batch = randomUUID()
        if (!req.cached || req.accounts || manual || !cache || config.health !== 'ready')
          await sync(req.accounts, manual)
      } else {
        if (!review || !cache || req.batch !== review.batch || !Number.isInteger(req.index))
          throw new BankError('Reopen the review to see the latest activity.')
        month = review.month
        batch = review.batch
        const next = { ...decisions() }
        const current = reviewMonth(cache, month, getTransactions(), next)
        if (
          JSON.stringify(current.rows) !== JSON.stringify(review.rows) ||
          JSON.stringify(current.changes) !== JSON.stringify(review.changes)
        )
          throw new BankError('Activity changed. Reopen the review.')
        if (req.decision === 'purpose') {
          const row = review.rows[req.index]
          if (
            !row ||
            row.ignored ||
            !needsPurpose(row) ||
            (req.purpose !== '' && !purposeOptions(row.amount).includes(req.purpose))
          )
            throw new BankError('Choose a purpose that matches the direction of the payment.')
          const purposes = { ...config.purposes }
          if (req.purpose) purposes[decisionKey(row)] = req.purpose
          else delete purposes[decisionKey(row)]
          const reviewItems = { ...config.reviewItems }
          delete reviewItems[row.bankRef]
          update({ purposes, reviewItems })
        } else if (req.decision === 'category') {
          const row = review.rows[req.index]
          if (
            !row ||
            row.ignored ||
            (bankKind(row) !== 'expense' && !usesBudgetItem(savedPurpose(row), row.amount)) ||
            typeof req.itemId !== 'string' ||
            (req.itemId !== '' && !reviewItems(month, live).some((item) => item.id === req.itemId))
          )
            throw new BankError(
              'Category unavailable. Reopen the review and choose an active budget item.'
            )
          update({ reviewItems: { ...config.reviewItems, [row.bankRef]: req.itemId } })
        } else if (req.decision === 'ignore' || req.decision === 'restore') {
          const row = review.rows[req.index]
          if (!row || row.ignored !== (req.decision === 'restore'))
            throw new BankError('Review the selection again.')
          if (req.decision === 'restore') delete next[row.bankRef]
          else
            next[row.bankRef] = {
              kind: 'ignored',
              date: row.date,
              amount: row.amount,
              status: 'posted'
            }
        } else if (req.decision === 'resolve' || req.decision === 'reopen') {
          const change = review.changes[req.index]
          if (!change || change.resolved !== (req.decision === 'reopen'))
            throw new BankError('Review the change again.')
          if (req.decision === 'reopen') {
            if (change.archived) throw new BankError('This entry is no longer posted.')
            delete next[change.bankRef]
          } else
            next[change.bankRef] = {
              kind: change.archived ? 'ignored' : 'resolved',
              date: change.date,
              amount: change.amount,
              status: change.status
            }
        } else throw new BankError('Invalid decision.')
        if (req.decision !== 'category' && req.decision !== 'purpose') {
          if (live) saveBankDecisions(next)
          else update({ sandboxDecisions: next })
        }
      }
      if (!cache) throw new BankError('No activity available.')
      const existing = getTransactions()
      const data = reviewMonth(cache, month, existing, decisions())
      const items = reviewItems(month, live)
      const learned = getLearnedMappings()
      const rules = new Map<string, Transaction>()
      for (const tx of existing) {
        if (live && tx.rememberPurpose && tx.purpose && tx.accountId) {
          const key = purposeKey({ ...tx, accountId: tx.accountId })
          if (key) rules.set(key, tx)
        }
      }
      const activeItems = new Set(items.map((item) => item.id))
      review = { ...data, batch, month }
      reviewStarted = Date.now()
      return {
        ...state(),
        refresh: manual?.result,
        preview: {
          pending: data.pending,
          accounts: data.accounts,
          changed: data.changed,
          changes: data.changes.map(
            ({
              description,
              amount,
              date,
              lastReviewed,
              previousAmount,
              previousDate,
              resolved,
              status,
              archived
            }) => ({
              description,
              amount,
              date,
              lastReviewed,
              previousAmount,
              previousDate,
              resolved,
              status,
              archived
            })
          ),
          batch,
          items: items.map(({ id, name }) => ({ id, name })),
          rows: data.rows.map((row) => {
            const { amount, description, accountId, date, duplicate, category, paymentHint } = row
            const purpose = savedPurpose(row)
            const rule =
              live && needsPurpose(row)
                ? rules.get(purposeKey({ ...row, merchant: displayMerchant(row) }))
                : undefined
            return {
              ignored: row.ignored,
              purpose,
              suggestedPurpose: rule?.purpose,
              duplicateReason: row.duplicateReason,
              previous: row.previous,
              candidates:
                live && duplicate
                  ? existing
                      .filter((t) => canReconcile(row, t))
                      .map(({ id, description, date }) => ({
                        id,
                        description,
                        date: date.slice(0, 10)
                      }))
                  : undefined,
              merchant: displayMerchant(row),
              category,
              paymentHint,
              suggestion:
                rule &&
                purpose &&
                purpose === rule.purpose &&
                usesBudgetItem(purpose, amount) &&
                activeItems.has(rule.itemId)
                  ? rule.itemId
                  : suggestItem(row, items, learned),
              savedItemId:
                (bankKind(row) === 'expense' || usesBudgetItem(purpose, amount)) &&
                config.reviewItems?.[row.bankRef] !== undefined
                  ? activeItems.has(config.reviewItems[row.bankRef])
                    ? config.reviewItems[row.bankRef]
                    : ''
                  : undefined,
              amount,
              description,
              accountId,
              date,
              duplicate
            }
          })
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
      const active = new Set(reviewItems(review.rows[0]?.budgetMonth ?? '', live).map((i) => i.id))
      if (
        !Array.isArray(req.itemIds) ||
        req.itemIds.length !== review.rows.length ||
        req.itemIds.some((id) => typeof id !== 'string' || (id && !active.has(id)))
      )
        throw new BankError('Budget items changed. Check the month again.')
      const matches = req.matches ?? []
      const remember = new Set(req.remember)
      const existing = getTransactions()
      if (
        !cache ||
        JSON.stringify(reviewMonth(cache, review.month, existing, decisions()).rows) !==
          JSON.stringify(review.rows)
      )
        throw new BankError('Activity changed. Reopen review before importing.')
      const linked = new Set<string>()
      const refs = new Set(existing.map((t) => t.bankRef))
      if (matches.length > review.rows.length) throw new BankError('Review the selection again.')
      for (const [i, row] of review.rows.entries()) {
        const id = matches[i]
        if (selected.has(i) && needsPurpose(row)) {
          const purpose = savedPurpose(row)
          if (!purpose || !purposeOptions(row.amount).includes(purpose))
            throw new BankError('Choose the purpose of each selected payment.')
          if (!usesBudgetItem(purpose, row.amount) && req.itemIds[i])
            throw new BankError('This payment should not affect a budget item.')
        }
        if (row.ignored && (id || selected.has(i)))
          throw new BankError('Restore ignored entries before importing.')
        if (refs.has(row.bankRef)) throw new BankError('Activity changed. Review again.')
        if (id) {
          const tx = existing.find((t) => t.id === id)
          if (!row.duplicate || selected.has(i) || linked.has(id) || !tx || !canReconcile(row, tx))
            throw new BankError('Match changed. Review again.')
          linked.add(id)
        }
      }
      const confirmed = new Set(req.confirmedPayments)
      const entries = review.rows
      const pairs = bankPaymentPairs(entries).filter(
        ([i, j]) => confirmed.has(i) && selected.has(i) && selected.has(j)
      )
      if (
        pairs.length !== confirmed.size ||
        pairs.some((pair) => pair.some((i) => existing.some((t) => canReconcile(entries[i], t))))
      )
        throw new BankError('Payment selection changed. Review both sides again.')
      const paymentRefs = pairs.map(([i, j]): [string, string] => [
        entries[i].bankRef,
        entries[j].bankRef
      ])
      const choices = review.rows.flatMap((row, i) =>
        selected.has(i) || matches[i]
          ? [
              {
                matchId: matches[i],
                purpose: savedPurpose(row),
                rememberPurpose: remember.has(i) && !!savedPurpose(row) && !!purposeKey(row),
                remember: remember.has(i) && bankKind(row) === 'expense',
                include: true,
                itemId: req.itemIds[i],
                duplicate: row.duplicate
              }
            ]
          : []
      )
      const rows = review.rows
        .filter((_, i) => selected.has(i) || matches[i])
        .map((row) => ({ ...row, merchant: displayMerchant(row) }))
      if (!rows.length || rows.length !== selected.size + linked.size)
        throw new BankError('Review the selection again.')
      review = undefined
      const result = importTransactions(rows, undefined, choices, paymentRefs)
      return {
        ...state(),
        imported: result.imported,
        matched: linked.size,
        paymentCount: pairs.length
      }
    } else throw new BankError('Reopen bank sync to refresh your connection.')
    return state()
  }
  // A completed check invalidates any older review batch without importing it.
  async function autoCheck(): Promise<void> {
    if (review && Date.now() - reviewStarted < 30 * 60 * 1000) return
    if (busy || Date.now() < nextCheck || !existsSync(file)) return
    busy = true
    try {
      load()
      if (
        !config.automatic ||
        !credentials ||
        config.link ||
        config.health === 'renew' ||
        config.health === 'choose'
      )
        return
      if (cache && Date.now() - Date.parse(cache.checkedAt) < 60 * 60 * 1000) return
      await sync()
    } catch {
      /* Keep the last complete snapshot and retry on the next interval. */
    } finally {
      busy = false
    }
  }
  void autoCheck()
  const timer = setInterval(() => void autoCheck(), 5 * 60 * 1000)
  timer.unref()
  ipcMain.handle('bank:request', async (event, req: BankRequest) => {
    const frame = event.senderFrame
    const expected = pathToFileURL(join(__dirname, '../renderer/index.html')).href
    if (!frame || frame !== event.sender.mainFrame || frame.url.split('#')[0] !== expected)
      throw new Error('Bank sync requires the packaged app.')
    if ((req.action === 'status' || req.action === 'summary') && busy) return state()
    if (busy) return { ...state(), error: 'Another sync is in progress.' }
    busy = true
    try {
      return await handle(req)
    } catch (e) {
      if (e instanceof ChooseAccounts) return { ...state(), options: e.options }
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

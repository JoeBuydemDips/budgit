import { createHash } from 'node:crypto'
import type { BankChange, BankDecisions, BankRow, BankOption } from '../shared/bank'
import type { AccountId, Transaction } from '../shared/types'
import { duplicateIndex } from '../shared/transactionEntry'

export type Post = <T>(path: string, body: Record<string, unknown>) => Promise<T>
type Account = { account_id: string; subtype: string; name?: string; mask?: string | null }
type Activity = {
  account_id: string
  transaction_id: string
  amount: number
  date: string
  name: string
  merchant_name?: string | null
  personal_finance_category?: { primary: string; detailed: string } | null
  pending: boolean
  iso_currency_code: string | null
}
type Page = {
  added: Activity[]
  modified: Activity[]
  removed: { transaction_id: string }[]
  has_more: boolean
  next_cursor: string
  transactions_update_status?: string
}
export class BankError extends Error {
  code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.code = code
  }
}

export class ChooseAccounts extends BankError {
  options: BankOption[]
  constructor(options: BankOption[]) {
    super('Choose which linked accounts to use.')
    this.options = options
  }
}

export interface BankCache {
  cursor: string
  activity: Activity[]
  removed: string[]
  sources: [string, AccountId][]
  checkedAt: string
  bankUpdated?: string
  requestedAt?: number
}

export async function readMonth(
  post: Post,
  access_token: string,
  month: string,
  existing: Transaction[],
  live: boolean
) {
  return reviewMonth(await syncActivity(post, access_token, live), month, existing)
}

export async function syncActivity(
  post: Post,
  access_token: string,
  live: boolean,
  previous?: BankCache,
  selection?: string[] | 'choose',
  manual?: { result?: 'requested' | 'unavailable' | 'recent' }
): Promise<BankCache> {
  const { accounts, item } = await post<{ accounts: Account[]; item: { institution_id: string } }>(
    '/accounts/get',
    { access_token }
  )
  if (live) {
    const { institution } = await post<{ institution: { name: string } }>(
      '/institutions/get_by_id',
      { institution_id: item.institution_id, country_codes: ['US'] }
    )
    if (!/^Capital One\b/i.test(institution.name))
      throw new BankError(
        'This version supports Capital One only. Disconnect and select Capital One.'
      )
  }
  const sources = new Map<string, AccountId>()
  const options: BankOption[] = []
  const previousSources = new Map(previous?.sources)

  const requested = Array.isArray(selection) ? new Set(selection) : undefined
  let ambiguous = false
  for (const [kind, id] of [
    ['checking', 'capital-one-checking'],
    ['credit card', 'capital-one-credit']
  ] as const) {
    const matches = accounts.filter((a) => a.subtype === kind)
    if (matches.length > 1 && !previous) ambiguous = true
    for (const [index, account] of matches.entries()) {
      const key = createHash('sha256').update(account.account_id).digest('hex')
      const selected = previous
        ? previousSources.get(account.account_id) === id
        : matches.length === 1
      const name = account.name?.trim() || (kind === 'checking' ? 'Checking' : 'Credit card')
      const mask = account.mask?.slice(-4)
      options.push({
        key,
        kind,
        label:
          name +
          (mask ? ' · •••• ' + mask : '') +
          (matches.length > 1 ? ' (#' + (index + 1) + ')' : ''),
        selected
      })

      if (requested ? requested.has(key) : selected) sources.set(account.account_id, id)
    }
  }
  if (!options.length)
    throw new BankError('No checking account or credit card is available on this connection.')
  const stale = previous && previous.sources.some(([key, id]) => sources.get(key) !== id)
  if (
    selection === 'choose' ||
    (!requested && (ambiguous || stale)) ||
    !sources.size ||
    new Set(sources.values()).size !== sources.size ||
    (requested && requested.size !== sources.size)
  )
    throw new ChooseAccounts(options)
  // The old cursor only covers the activity we kept for the earlier selection.
  let requestedAt = previous?.requestedAt
  if (manual) {
    if (![...sources.values()].includes('capital-one-checking')) manual.result = 'unavailable'
    else if (requestedAt && Date.now() - requestedAt < 300000) manual.result = 'recent'
    else {
      try {
        await post('/transactions/refresh', { access_token })
        requestedAt = Date.now()
        manual.result = 'requested'
      } catch (error) {
        // Optional refresh can be unavailable for this plan or institution.
        // Keep authorization and transport failures visible.
        if (!(error instanceof BankError) || !error.code) throw error
        manual.result = 'unavailable'
      }
    }
  }
  if (previous && (stale || sources.size !== previous.sources.length)) previous = undefined
  // Stage the entire pagination cycle before replacing the durable snapshot.
  const activity = new Map((previous?.activity ?? []).map((tx) => [tx.transaction_id, tx]))
  const removed = new Set(previous?.removed)
  let cursor = previous?.cursor ?? ''
  for (let page = 0; ; page++) {
    if (page >= 50) throw new BankError('Too many pages to review safely.')
    const data = await post<Page>('/transactions/sync', {
      access_token,
      count: 500,
      ...(cursor ? { cursor } : {})
    })
    if (data.transactions_update_status === 'NOT_READY')
      throw new BankError('Plaid is preparing transactions. Try again shortly.')
    for (const tx of [...data.added, ...data.modified]) {
      const { account_id, transaction_id, amount, date, name, pending, iso_currency_code } = tx
      activity.set(transaction_id, {
        account_id,
        transaction_id,
        amount,
        date,
        name,
        merchant_name: tx.merchant_name ?? null,
        personal_finance_category: tx.personal_finance_category
          ? {
              primary: tx.personal_finance_category.primary,
              detailed: tx.personal_finance_category.detailed
            }
          : null,
        pending,
        iso_currency_code
      })
      removed.delete(tx.transaction_id)
    }
    for (const tx of data.removed) {
      activity.delete(tx.transaction_id)
      removed.add(tx.transaction_id)
    }
    if (!data.has_more) {
      cursor = data.next_cursor ?? ''
      break
    }
    if (!data.next_cursor || data.next_cursor === cursor)
      throw new BankError('Incomplete bank data. Try again.')
    cursor = data.next_cursor
  }
  return {
    cursor,
    activity: [...activity.values()].filter((tx) => sources.has(tx.account_id)),
    removed: [...removed],
    sources: [...sources],
    requestedAt,
    checkedAt: new Date().toISOString()
  }
}

function compatibleEntry(row: BankRow & { budgetMonth: string }, tx: Transaction): boolean {
  return (
    !tx.bankRef &&
    !tx.transfer &&
    tx.budgetMonth === row.budgetMonth &&
    Math.round(tx.amount * 100) === Math.round(row.amount * 100) &&
    (!tx.accountId || tx.accountId === row.accountId)
  )
}

export function canMatch(row: BankRow & { budgetMonth: string }, tx: Transaction) {
  return compatibleEntry(row, tx) && tx.date.slice(0, 10) === row.date
}

// Date drift is a review hint. Never move an existing entry to another month.
export function canReconcile(row: BankRow & { budgetMonth: string }, tx: Transaction) {
  const days = Math.abs(Date.parse(row.date) - Date.parse(tx.date.slice(0, 10))) / 86400000
  return days <= 3 && compatibleEntry(row, tx)
}

export function reviewMonth(
  cache: BankCache,
  month: string,
  existing: Transaction[],
  decisions: BankDecisions = {}
) {
  if (!/^\d{4}-(0[1-9]|1[012])$/.test(month)) throw new BankError('Choose a valid budget month.')
  const sources = new Map(cache.sources)
  const removed = cache.removed
  const hash = (id: string) => createHash('sha256').update(id).digest('hex')
  const saved = new Map(existing.filter((t) => t.bankRef).map((t) => [t.bankRef, t]))
  const seen = duplicateIndex(existing)
  let pending = 0
  const changes: (BankChange & { bankRef: string })[] = []
  function compare(bankRef: string, status: BankChange['status'], tx?: Activity) {
    const prior = saved.get(bankRef)
    const decision = decisions[bankRef]
    if (!prior && !decision) return
    const previousDate = prior?.date.slice(0, 10) ?? decision.date
    const previousAmount = prior?.amount ?? decision.amount
    const date = tx?.date ?? previousDate
    const amount = tx?.amount ?? previousAmount
    if ((prior?.budgetMonth ?? previousDate.slice(0, 7)) !== month && date.slice(0, 7) !== month)
      return
    if (status === 'posted' && previousDate === date && previousAmount === amount && !decision)
      return
    const resolved =
      decision?.status === status &&
      (status === 'removed' || (decision.date === date && decision.amount === amount))
    changes.push({
      bankRef,
      description: prior?.description || tx?.name || 'Ignored transaction',
      previousDate,
      previousAmount,
      date,
      amount,
      status,
      resolved,
      lastReviewed:
        !resolved && decision
          ? { status: decision.status, date: decision.date, amount: decision.amount }
          : undefined,
      archived: !prior
    })
  }
  for (const id of removed) compare(hash(id), 'removed')
  const rows: Array<BankRow & { bankRef: string; budgetMonth: string; itemName: string }> = []
  // Merchant labels often differ between manual, CSV and bank records.
  const removedRefs = new Set(removed.map(hash))
  const possible = new Map<number, Transaction[]>()
  for (const tx of existing) {
    const cents = Math.round(tx.amount * 100)
    const group = possible.get(cents) ?? []
    group.push(tx)
    possible.set(cents, group)
  }
  for (const tx of cache.activity) {
    const id = tx.transaction_id
    const accountId = sources.get(tx.account_id)
    if (!accountId) continue
    const bankRef = hash(id)
    const prior = saved.get(bankRef)
    const decision = decisions[bankRef]
    if (prior || (tx.pending && decision)) {
      compare(bankRef, tx.pending ? 'pending' : 'posted', tx)
      continue
    }
    if (!tx.date.startsWith(month + '-')) continue
    if (tx.pending) {
      pending++
      continue
    }
    if (
      !id ||
      tx.iso_currency_code !== 'USD' ||
      !Number.isSafeInteger(Math.round(tx.amount * 100)) ||
      Math.abs(tx.amount * 100 - Math.round(tx.amount * 100)) > 0.00001
    )
      throw new BankError('This sync supports USD transactions in whole cents only.')
    if (!tx.amount) continue
    const row = {
      accountId,
      bankRef,
      ignored:
        decision?.kind === 'ignored' &&
        decision.date === tx.date &&
        decision.amount === tx.amount &&
        decision.status === 'posted',
      previous: decision
        ? { date: decision.date, amount: decision.amount, status: decision.status }
        : undefined,
      amount: tx.amount,
      date: tx.date,
      description: tx.name,
      merchant: tx.merchant_name ?? undefined,
      category: tx.personal_finance_category?.primary,
      paymentHint: tx.personal_finance_category?.detailed === 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT',
      budgetMonth: month,
      itemName: 'Uncategorized'
    }
    const near = possible
      .get(Math.round(row.amount * 100))
      ?.find(
        (t) =>
          (!t.accountId || t.accountId === accountId) &&
          Math.abs(Date.parse(t.date.slice(0, 10)) - Date.parse(row.date)) <= 3 * 86400000 &&
          (!t.bankRef ||
            removedRefs.has(t.bankRef) ||
            t.description.trim().toLowerCase() === row.description.trim().toLowerCase())
      )
    const duplicateReason = near
      ? (near.bankRef ? 'Similar bank entry' : 'Local entry') + ' · ' + near.date.slice(0, 10)
      : seen.has(row)
        ? 'Same day, description and amount'
        : undefined
    rows.push({ ...row, duplicateReason, duplicate: !!duplicateReason })
    seen.add(row)
  }
  return {
    rows,
    accounts: [...sources.values()],
    pending,
    changes,
    changed: changes.filter((c) => !c.resolved).length
  }
}

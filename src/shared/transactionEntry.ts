import type { Transaction } from './types'

type Entry = Pick<Transaction, 'date' | 'amount' | 'description' | 'card' | 'accountId'>

export function transactionKey(tx: Entry) {
  return JSON.stringify([
    tx.date.slice(0, 10),
    Math.round(tx.amount * 100),
    tx.description.trim().replace(/\s+/g, ' ').toLowerCase(),
    tx.accountId || tx.card?.trim().toLowerCase() || ''
  ])
}

// Preserve possible duplicate warnings on older rows without a local account.
export function duplicateIndex(rows: Entry[]) {
  const known = new Set<string>()
  const legacy = new Set<string>()
  const all = new Set<string>()
  const originalKey = (tx: Entry) => transactionKey({ ...tx, accountId: undefined })
  function add(tx: Entry) {
    all.add(originalKey(tx))
    if (tx.accountId) known.add(transactionKey(tx))
    else legacy.add(originalKey(tx))
  }
  rows.forEach(add)
  return {
    add,
    has(tx: Entry) {
      return tx.accountId
        ? known.has(transactionKey(tx)) || legacy.has(originalKey(tx))
        : all.has(originalKey(tx))
    }
  }
}

export function localDay(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-')
}

// Accept one standalone amount. Never guess between multiple numbers.
export function parseQuickExpense(text: string, month: string, now = new Date()) {
  const day = new Date(now)
  const relative = text.match(/\b(today|yesterday)\b/i)?.[0]
  if (relative?.toLowerCase() === 'yesterday') day.setDate(day.getDate() - 1)
  const date = localDay(day)
  const values = [
    ...text.matchAll(/(?:^|\s)\$?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?=\s|$)/g)
  ]
  if (values.length !== 1) return null
  const amount = Number(values[0][1].replaceAll(',', ''))
  if (!Number.isSafeInteger(Math.round(amount * 100)) || amount <= 0) return null
  const description = text
    .replace(values[0][0], ' ')
    .replace(/\b(today|yesterday)\b/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  return { description, amount, date: relative || date.startsWith(month) ? date : month + '-01' }
}

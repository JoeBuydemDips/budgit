import type { Transaction } from './types'

export function transactionKey(tx: Pick<Transaction, 'date' | 'amount' | 'description' | 'card'>) {
  return JSON.stringify([
    tx.date.slice(0, 10),
    Math.round(tx.amount * 100),
    tx.description.trim().replace(/\s+/g, ' ').toLowerCase(),
    tx.card?.trim().toLowerCase() || ''
  ])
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

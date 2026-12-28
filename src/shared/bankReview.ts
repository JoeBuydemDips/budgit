import type { BankRow, BankKind, Purpose } from './bank'
import type { BudgetItem, LearnedItemMapping } from './types'
import { needsPaymentReview, postingWindowDays } from './cardPayments'
import { getLearnedMappingsForMerchant, inferItemFromDescription } from './categoryInference'

export const purposeLabels: Record<Purpose, string> = {
  expense: 'Expense',
  income: 'Income',
  transfer: 'Own-account transfer',
  gift: 'Gift',
  refund: 'Refund',
  reimbursement: 'Reimbursement'
}
export function purposeOptions(amount: number): Purpose[] {
  return amount > 0
    ? ['expense', 'gift', 'transfer']
    : ['income', 'gift', 'refund', 'reimbursement', 'transfer']
}
export function usesBudgetItem(purpose: Purpose | undefined, amount: number) {
  return (
    purpose === 'expense' ||
    purpose === 'refund' ||
    purpose === 'reimbursement' ||
    (purpose === 'gift' && amount > 0)
  )
}
const service = /\b(?:cash\s*app|zelle|venmo|pay\s*pal)\b/i
export function personalPayment(row: Pick<BankRow, 'description' | 'merchant'>) {
  return service.test(row.description) || service.test(row.merchant ?? '')
}
export function purposeKey(
  row: Pick<BankRow, 'description' | 'merchant' | 'amount' | 'accountId'>
) {
  const name = row.description.trim().toLowerCase().replace(/\s+/g, ' ')
  // A provider or generic bank label alone never identifies a counterparty.
  const detail = name
    .replace(new RegExp(service.source, 'gi'), ' ')
    .replace(
      /\b(?:debit|credit|card|transfer|instant|cashout|payment|purchase|sent|received|from|to|via|online|money|p2p|ach|pos|pymt|in|out|mobile|web|acct|bank|withdrawal|deposit)\b/g,
      ' '
    )
  if (!/[a-z]{3}/.test(detail)) return ''
  return JSON.stringify([
    row.accountId,
    Math.sign(row.amount),
    name,
    row.merchant?.trim().toLowerCase() ?? ''
  ])
}
export function needsPurpose(row: BankRow) {
  return ['credit', 'transfer', 'refund'].includes(bankKind(row))
}
export function displayMerchant(row: BankRow): string {
  const name = (row.merchant?.trim() || row.description.trim()).replace(/\s+/g, ' ')
  const ride = /^uber\s+\d+\s+\w+\*+(pool|trip|eats)\*+$/i.exec(name)
  if (ride) return 'Uber ' + ride[1][0].toUpperCase() + ride[1].slice(1).toLowerCase()
  return (
    name
      .replace(/^(?:debit card purchase|pos purchase|checkcard)\s+/i, '')
      .replace(/\s+#\d{3,}$/, '')
      .trim() ||
    row.description ||
    'Transaction'
  )
}

export function bankKind(row: BankRow): BankKind {
  const incoming = row.amount < 0
  if (incoming && /\b(refund|refunded|return|reversal|reimbursement)\b/i.test(row.description))
    return 'refund'
  if (personalPayment(row)) return 'transfer'
  if (needsPaymentReview(row)) return 'payment'
  if (
    row.accountId === 'capital-one-checking' &&
    incoming &&
    (row.category === 'INCOME' || /\b(payroll|salary|wages)\b/i.test(row.description))
  )
    return 'income'
  if (
    /\btransfer\b/i.test(row.description) ||
    row.category === (incoming ? 'TRANSFER_IN' : 'TRANSFER_OUT')
  )
    return 'transfer'
  if (!incoming) return 'expense'
  return 'credit'
}

export function suggestItem(
  row: BankRow,
  items: BudgetItem[],
  learned: LearnedItemMapping[]
): string {
  if (personalPayment(row) || bankKind(row) !== 'expense') return ''
  const merchant = displayMerchant(row)
  for (const name of [merchant, row.description]) {
    const remembered = getLearnedMappingsForMerchant(name, learned)
    if (remembered && items.some((item) => item.id === remembered.itemId)) return remembered.itemId
  }
  const match = /^uber eats\b|^starbucks\b|^mcdonald['’]?s\b/i.test(merchant)
    ? /^(dining out|dining|eating out|restaurants|coffee)$/i
    : /^(uber|lyft)\b/i.test(merchant)
      ? /^(transportation|rideshare|ride share|transit)$/i
      : undefined
  return (
    (match && items.find((item) => match.test(item.name))?.id) ||
    inferItemFromDescription(merchant, items, learned) ||
    ''
  )
}

// Only propose a pair when both accounts independently identify a payment.
// Include duplicate candidates in the ambiguity check, even if unchecked.
export function bankPaymentPairs(rows: BankRow[]): [number, number][] {
  const payments = rows.flatMap((row, i) => (bankKind(row) === 'payment' ? [i] : []))
  const checks = payments.filter((i) => rows[i].accountId === 'capital-one-checking')
  const credits = payments.filter((i) => rows[i].accountId === 'capital-one-credit')
  const candidates: [number, number][] = []
  const counts = new Map<number, number>()
  for (const i of checks) {
    for (const j of credits) {
      const a = rows[i],
        b = rows[j]
      if (
        Math.round(a.amount * 100) !== Math.round(-b.amount * 100) ||
        !(Math.abs(Date.parse(a.date) - Date.parse(b.date)) <= postingWindowDays * 86400000)
      )
        continue
      candidates.push([i, j])
      for (const k of [i, j]) counts.set(k, (counts.get(k) ?? 0) + 1)
    }
  }
  return candidates.filter(
    ([i, j]) =>
      !rows[i].duplicate && !rows[j].duplicate && counts.get(i) === 1 && counts.get(j) === 1
  )
}

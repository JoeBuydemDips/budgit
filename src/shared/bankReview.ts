import type { BankRow, BankKind } from './bank'
import type { BudgetItem, LearnedItemMapping } from './types'
import { needsPaymentReview } from './cardPayments'
import { getLearnedMappingsForMerchant, inferItemFromDescription } from './categoryInference'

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
  if (bankKind(row) !== 'expense') return ''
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

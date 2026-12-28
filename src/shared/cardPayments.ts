import type { Transaction } from './types'

export const postingWindowDays = 7

// Hints only. A bank name alone could also be an ordinary purchase or fee.
export function looksLikePayment(tx: Pick<Transaction, 'description' | 'paymentHint'>): boolean {
  const text = tx.description
  if (/\b(interest|fee|fees|refund|reversal|cashback|rewards?)\b/i.test(text)) return false
  if (tx.paymentHint) return true
  const bank = /\b(capital\s*one|cap\s*one|cap1)\b/i.test(text)
  const payment = /\b(payment|pymt|pmt|autopay|epay)\b/i.test(text)
  return (
    (bank && (payment || /withdrawal.*mobile/i.test(text))) ||
    /\b(credit card payment|cardmember payment|payment received|payment thank you|mobile pymt)\b/i.test(
      text
    )
  )
}

// Budgit records outflows as positive. A card payment leaves checking and credits the card.
function paymentDirection(tx: Pick<Transaction, 'amount' | 'accountId'>): boolean {
  if (tx.accountId === 'capital-one-checking') return tx.amount > 0
  if (tx.accountId === 'capital-one-credit') return tx.amount < 0
  return true
}

export function needsPaymentReview(
  tx: Pick<
    Transaction,
    | 'amount'
    | 'accountId'
    | 'description'
    | 'transfer'
    | 'paymentDismissed'
    | 'paymentHint'
    | 'purpose'
  >
): boolean {
  return (
    !tx.purpose &&
    !tx.transfer &&
    !tx.paymentDismissed &&
    paymentDirection(tx) &&
    looksLikePayment(tx)
  )
}

export function canPair(a: Transaction, b: Transaction): boolean {
  return (
    a.id !== b.id &&
    !a.purpose &&
    !b.purpose &&
    paymentDirection(a) &&
    paymentDirection(b) &&
    !a.transfer?.peerId &&
    !b.transfer?.peerId &&
    a.amount * b.amount < 0 &&
    Math.round(Math.abs(a.amount) * 100) === Math.round(Math.abs(b.amount) * 100) &&
    Math.abs(Date.parse(a.date.slice(0, 10)) - Date.parse(b.date.slice(0, 10))) <=
      postingWindowDays * 86400000
  )
}

import type { Transaction } from './types'

export const postingWindowDays = 7

// Hints only. A bank name alone could also be an ordinary purchase or fee.
export function looksLikePayment(tx: Transaction): boolean {
  const text = tx.description
  if (/\b(interest|fee|fees|refund|reversal|cashback|rewards?)\b/i.test(text)) return false
  const bank = /\b(capital\s*one|cap\s*one|cap1)\b/i.test(text)
  const payment = /\b(payment|pymt|pmt|autopay|epay)\b/i.test(text)
  return (
    (bank && (payment || /withdrawal.*mobile/i.test(text))) ||
    /\b(credit card payment|cardmember payment|payment received|payment thank you|mobile pymt)\b/i.test(
      text
    )
  )
}

export function needsPaymentReview(tx: Transaction): boolean {
  return !tx.transfer && !tx.paymentDismissed && looksLikePayment(tx)
}

export function canPair(a: Transaction, b: Transaction): boolean {
  return (
    a.id !== b.id &&
    !a.transfer?.peerId &&
    !b.transfer?.peerId &&
    a.amount * b.amount < 0 &&
    Math.round(Math.abs(a.amount) * 100) === Math.round(Math.abs(b.amount) * 100) &&
    Math.abs(Date.parse(a.date.slice(0, 10)) - Date.parse(b.date.slice(0, 10))) <=
      postingWindowDays * 86400000
  )
}

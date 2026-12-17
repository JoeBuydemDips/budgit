import test from 'node:test'
import assert from 'node:assert/strict'
import { canPair, needsPaymentReview } from '../src/shared/cardPayments.ts'

const withdrawal = {
  id: 'checking',
  amount: 350,
  date: '2026-01-31',
  description: 'Withdrawal CAPITAL ONE MOBILE'
}
const receipt = {
  id: 'card',
  amount: -350,
  date: '2026-02-03T00:00:00Z',
  description: 'Capital One Payment Thank You'
}

test('a card payment can cross a month boundary and arrive after a single-side confirmation', () => {
  assert.ok(canPair(withdrawal, receipt))
  assert.ok(canPair(receipt, { ...withdrawal, transfer: {} }))
  assert.ok(canPair(withdrawal, { ...receipt, date: '2026-02-07' }))
  assert.ok(!canPair(withdrawal, { ...receipt, date: '2026-02-08' }))
})

test('pairing requires opposite directions, exact cents, and no existing link', () => {
  for (const amount of [350, 0, -349.99, -350.01, -120]) {
    assert.ok(!canPair(withdrawal, { ...receipt, amount }))
  }
  assert.ok(!canPair(withdrawal, { ...receipt, transfer: { peerId: 'other' } }))
})

test('review flags payment descriptions, not fees, refunds or confirmed decisions', () => {
  assert.ok(needsPaymentReview(withdrawal))
  assert.ok(needsPaymentReview(receipt))
  for (const description of [
    'Capital One',
    'Capital One payment fee',
    'Capital One interest',
    'Capital One payment reversal',
    'Capital One payment refund',
    'Utility payment'
  ]) {
    assert.ok(!needsPaymentReview({ ...withdrawal, description }))
  }
  assert.ok(!needsPaymentReview({ ...withdrawal, paymentDismissed: true }))
  assert.ok(!needsPaymentReview({ ...withdrawal, transfer: {} }))
})

test('known payment directions exclude same-account reversals and reversed account roles', () => {
  const checking = { ...withdrawal, accountId: 'capital-one-checking' }
  const card = { ...receipt, accountId: 'capital-one-credit' }
  assert.ok(canPair(checking, card))
  assert.ok(canPair(card, checking))
  assert.ok(canPair(checking, receipt))
  assert.ok(canPair(withdrawal, card))
  for (const wrong of [
    { ...card, accountId: checking.accountId },
    { ...checking, accountId: card.accountId }
  ]) {
    assert.ok(!needsPaymentReview(wrong))
    assert.ok(!canPair(wrong, wrong.amount > 0 ? receipt : withdrawal))
  }
  assert.ok(!canPair(checking, { ...card, accountId: checking.accountId }))
  assert.ok(!canPair(card, { ...checking, accountId: card.accountId }))
})

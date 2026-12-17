import test from 'node:test'
import assert from 'node:assert/strict'
import {
  duplicateIndex,
  parseQuickExpense,
  transactionKey
} from '../src/shared/transactionEntry.ts'

const now = new Date(2026, 0, 1, 0, 15)
test('quick entry follows local dates across years and respects a selected month', () => {
  assert.deepEqual(parseQuickExpense('Market $1,085.42 yesterday', '2026-01', now), {
    amount: 1085.42,
    description: 'Market',
    date: '2025-12-31'
  })
  assert.equal(parseQuickExpense('22 Fuel', '2025-11', now).date, '2025-11-01')
  assert.equal(parseQuickExpense('Fuel 22 today', '2026-01', now).date, '2026-01-01')
})
test('refuse ambiguous, missing or malformed amounts', () => {
  for (const text of ['Cafe 4 5', 'Shop -20', 'Cafe 0', 'Food', 'Market 1.002', 'Fuel $12,34'])
    assert.equal(parseQuickExpense(text, '2026-01', now), null)
})
test('category edits preserve duplicate identity while credits and accounts are distinct', () => {
  const tx = {
    description: 'Market  Place',
    date: '2026-01-01',
    card: '1234',
    amount: 20,
    itemId: 'food'
  }
  assert.equal(
    transactionKey(tx),
    transactionKey({ ...tx, description: 'market place ', itemId: 'misc' })
  )
  for (const change of [{ amount: -20 }, { card: '4567' }, { date: '2026-01-02' }])
    assert.notEqual(transactionKey(tx), transactionKey({ ...tx, ...change }))
})

test('repeat uploads use local account identity and preserve legacy warnings', () => {
  const row = { date: '2026-01-01', description: 'Market', amount: 35, card: '1234' }
  const checking = { ...row, accountId: 'capital-one-checking' }
  const credit = { ...row, accountId: 'capital-one-credit' }
  const seen = duplicateIndex([checking])
  assert.ok(seen.has({ ...checking, card: undefined }))
  assert.ok(!seen.has(credit))
  assert.ok(seen.has(row))
  seen.add(credit)
  assert.ok(seen.has(credit))
  assert.ok(duplicateIndex([row]).has(checking))
  assert.ok(!duplicateIndex([row]).has({ ...checking, card: '5678' }))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(
      ['../shared/transactionEntry', './categoryInference', './cardPayments'].includes(specifier)
        ? specifier + '.ts'
        : specifier,
      context
    )
  }
})
const { readMonth, syncActivity, reviewMonth, BankError, canMatch, canReconcile } =
  await import('../src/main/plaid.ts')
const {
  bankPaymentPairs,
  bankKind,
  suggestItem,
  displayMerchant,
  needsPurpose,
  purposeKey,
  purposeOptions
} = await import('../src/shared/bankReview.ts')
hooks.deregister()
const checking = { account_id: 'a', subtype: 'checking' }
const card = { account_id: 'b', subtype: 'credit card' }
const row = {
  transaction_id: 'one',
  account_id: 'a',
  name: 'Capital One payment',
  date: '2026-01-30',
  amount: 350,
  iso_currency_code: 'USD',
  pending: false
}
const page = { added: [row], modified: [], removed: [], has_more: false }
function fixture(pages = [page], accounts = [checking, card], name = 'Capital One') {
  return async (path, body) => {
    if (path === '/accounts/get') return { accounts, item: { institution_id: 'bank' } }
    if (path === '/institutions/get_by_id') return { institution: { name } }
    assert.equal(path, '/transactions/sync')
    return pages[body.cursor ? 1 : 0]
  }
}
// Plain JavaScript test helper.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function read(post, existing = []) {
  return readMonth(post, '', '2026-01', existing, true)
}
test('applies all pages before review and excludes pending and other months', async () => {
  const first = {
    ...page,
    has_more: true,
    next_cursor: 'next',
    added: [
      row,
      { ...row, transaction_id: 'two' },
      { ...row, transaction_id: 'three', pending: true },
      { ...row, transaction_id: 'four', date: '2026-02-01' }
    ]
  }
  const last = {
    ...page,
    added: [{ ...row, account_id: 'b', transaction_id: 'five', amount: -351 }],
    modified: [{ ...row, amount: 351 }],
    removed: [{ transaction_id: 'two' }]
  }
  const { rows, pending } = await read(fixture([first, last]))
  assert.equal(pending, 1)
  assert.deepEqual(
    rows.map((t) => [t.accountId, t.amount]),
    [
      ['capital-one-checking', 351],
      ['capital-one-credit', -351]
    ]
  )
})
test('review flags CSV or manual overlap and never reimports an existing bank ID', async () => {
  const prior = { date: row.date, amount: 350, description: 'Different wording' }
  const { rows } = await read(fixture(), [prior])
  assert.equal(rows[0].duplicate, true)
  assert.equal((await read(fixture(), rows)).rows.length, 0)
  const changed = await read(fixture(), [{ ...rows[0], amount: 300 }])
  assert.equal(changed.changed, 1)
  assert.equal(changed.rows.length, 0)
})
test('rejects ambiguous accounts, non-Capital One live data, incomplete pagination and foreign currency', async () => {
  await assert.rejects(
    read(fixture([page], [checking, { ...checking, account_id: 'other' }])),
    /Choose which/
  )
  await assert.rejects(read(fixture([page], [checking], 'Another bank')), /Capital One only/)
  await assert.rejects(read(fixture([{ ...page, has_more: true }])), /Incomplete/)
  await assert.rejects(
    read(fixture([{ ...page, added: [{ ...row, iso_currency_code: 'CAD' }] }])),
    /USD/
  )
})

test('incremental sync keeps unreviewed months and commits only complete pages', async () => {
  const original = await syncActivity(fixture([{ ...page, next_cursor: 'saved' }]), '', true)
  const first = {
    ...page,
    added: [{ ...row, transaction_id: 'feb', date: '2026-02-02' }],
    has_more: true,
    next_cursor: 'intermediate'
  }
  const last = { ...page, added: [], modified: [{ ...row, amount: 399 }], next_cursor: 'complete' }
  const calls = []
  const fetchPage = fixture()
  const updated = await syncActivity(
    async (path, body) => {
      if (path !== '/transactions/sync') return fetchPage(path, body)
      calls.push(body.cursor)
      return body.cursor === 'saved' ? first : last
    },
    '',
    true,
    original
  )
  assert.deepEqual(calls, ['saved', 'intermediate'])
  assert.equal(updated.cursor, 'complete')
  assert.equal(reviewMonth(updated, '2026-02', []).rows.length, 1)
  assert.equal(reviewMonth(updated, '2026-01', []).rows[0].amount, 399)
  await assert.rejects(
    syncActivity(fixture([first, { ...first, next_cursor: 'saved' }]), '', true, original),
    /Incomplete/
  )
  assert.equal(original.cursor, 'saved')
  assert.equal(original.activity[0].amount, 350)
  assert.equal(original.activity.length, 1)
})
test('removal from the feed flags a saved row without deleting it', async () => {
  const original = await syncActivity(fixture([{ ...page, next_cursor: 'saved' }]), '', true)
  const saved = reviewMonth(original, '2026-01', []).rows
  const updated = await syncActivity(
    fixture([
      page,
      { ...page, added: [], removed: [{ transaction_id: 'one' }], next_cursor: 'now' }
    ]),
    '',
    true,
    original
  )
  assert.equal(reviewMonth(updated, '2026-01', saved).changed, 1)
  assert.equal(saved.length, 1)
  assert.equal(updated.activity.length, 0)
})

test('extra linked accounts require a choice, retain stable IDs and replay history when switched', async () => {
  const other = { ...checking, account_id: 'other', mask: '4567', name: 'Second checking' }
  const accounts = [checking, other, card]
  const feed = {
    ...page,
    next_cursor: 'saved',
    added: [
      row,
      { ...row, transaction_id: 'two', account_id: 'other' },
      { ...row, transaction_id: 'three', account_id: 'b' }
    ]
  }
  const post = fixture([feed, { ...page, added: [], next_cursor: 'next' }], accounts)
  let options
  await assert.rejects(syncActivity(post, '', false), (error) => {
    options = error.options
    return options.length === 3
  })
  assert.match(options[1].label, /4567/)
  assert.deepEqual(
    options.map((o) => o.selected),
    [false, false, true]
  )
  const [a, b, c] = options.map((o) => o.key)
  for (const invalid of [[], [a, b], [c, 'unknown']]) {
    await assert.rejects(syncActivity(post, '', false, undefined, invalid), /Choose which/)
  }
  const first = await syncActivity(post, '', false, undefined, [b, c])
  assert.deepEqual(
    first.activity.map((t) => t.transaction_id),
    ['two', 'three']
  )
  const resumed = await syncActivity(
    fixture([feed, { ...page, added: [], next_cursor: 'next' }], [other, card, checking]),
    '',
    false,
    JSON.parse(JSON.stringify(first))
  )
  assert.equal(resumed.cursor, 'next')
  assert.deepEqual(resumed.activity, first.activity)
  await assert.rejects(syncActivity(fixture(), '', false, resumed), /Choose which/)
  const switched = await syncActivity(post, '', false, resumed, [a])
  assert.deepEqual(
    switched.activity.map((t) => t.transaction_id),
    ['one']
  )
  assert.equal(switched.cursor, 'saved')
})

test('bank review preserves ambiguous credits and distinguishes payment direction and fees', () => {
  const tx = { accountId: 'capital-one-checking', amount: -500, description: 'United Airlines' }
  assert.equal(bankKind(tx), 'credit')
  assert.equal(bankKind({ ...tx, description: 'Airline refund' }), 'refund')
  assert.equal(bankKind({ ...tx, description: 'Payroll' }), 'income')
  assert.equal(bankKind({ ...tx, category: 'TRANSFER_IN' }), 'transfer')
  assert.equal(bankKind({ ...tx, description: 'Capital One payment', amount: 350 }), 'payment')
  assert.equal(bankKind({ ...tx, accountId: 'capital-one-credit', paymentHint: true }), 'payment')
  assert.equal(
    bankKind({ ...tx, description: 'Capital One interest fee', amount: 8, paymentHint: true }),
    'expense'
  )
})
test('merchant cleanup, budget suggestions and remembered choices leave the original intact', () => {
  const tx = {
    description: 'Uber 063015 SF**POOL**',
    amount: 5.4,
    accountId: 'capital-one-checking'
  }
  const items = [
    { id: 'rides', name: 'Transportation' },
    { id: 'food', name: 'Dining Out' }
  ]
  assert.equal(displayMerchant(tx), 'Uber Pool')
  assert.equal(suggestItem(tx, items, []), 'rides')
  assert.equal(suggestItem({ ...tx, merchant: 'Uber Eats' }, items, []), 'food')
  assert.equal(suggestItem({ ...tx, description: 'Starbucks' }, items, []), 'food')
  assert.equal(suggestItem(tx, items, [{ merchantName: 'Uber Pool', itemId: 'food' }]), 'food')
  assert.equal(suggestItem(tx, [], []), '')
  assert.equal(suggestItem({ ...tx, amount: -5 }, items, []), '')
  assert.equal(suggestItem({ ...tx, paymentHint: true }, items, []), '')
  assert.equal(tx.description, 'Uber 063015 SF**POOL**')
})

test('manual refresh is separate from ordinary sync and repeated requests reuse recent refresh', async () => {
  let calls = 0
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  const post = async (path, body) => {
    if (path === '/transactions/refresh') {
      calls++
      return {}
    }
    return fixture()(path, body)
  }
  const initial = await syncActivity(post, '', true)
  assert.equal(calls, 0)
  const first = {},
    second = {}
  const refreshed = await syncActivity(post, '', true, initial, undefined, first)
  await syncActivity(post, '', true, refreshed, undefined, second)
  assert.equal(first.result, 'requested')
  assert.equal(second.result, 'recent')
  assert.equal(calls, 1)
})
test('credit-only and unavailable refresh still check posted activity, renewal failures surface', async () => {
  const credit = {}
  await syncActivity(fixture([page], [card]), '', true, undefined, undefined, credit)
  assert.equal(credit.result, 'unavailable')
  const unsupported = {}
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  const post = async (path, body) => {
    if (path === '/transactions/refresh') throw new BankError('unsupported', 'PRODUCT_NOT_ENABLED')
    return fixture()(path, body)
  }
  const data = await syncActivity(post, '', true, undefined, undefined, unsupported)
  assert.equal(data.activity.length, 1)
  assert.equal(unsupported.result, 'unavailable')
  await assert.rejects(
    syncActivity(
      async (path, body) => {
        if (path === '/transactions/refresh') throw new BankError('renew')
        return fixture()(path, body)
      },
      '',
      true,
      undefined,
      undefined,
      {}
    ),
    /renew/
  )
})
test('matching requires the same month, day, amount, direction and compatible account', async () => {
  const [entry] = (await read(fixture())).rows
  const tx = { date: entry.date, amount: entry.amount, budgetMonth: entry.budgetMonth }
  assert(canMatch(entry, tx))
  assert(canMatch(entry, { ...tx, accountId: entry.accountId }))
  for (const patch of [
    { transfer: {} },
    { bankRef: 'x' },
    { date: '2026-01-29' },
    { amount: -entry.amount },
    { amount: entry.amount + 0.01 },
    { budgetMonth: '2026-02' },
    { accountId: 'capital-one-credit' }
  ])
    assert(!canMatch(entry, { ...tx, ...patch }))
  assert.equal(
    (await read(fixture(), [{ ...tx, description: 'Already entered', bankRef: entry.bankRef }]))
      .rows.length,
    0
  )
})

test('one bulk checking payment pairs with its card credit, leaving purchases separate', async () => {
  const debit = { ...row, name: 'CAPITAL ONE MOBILE PMT', date: '2026-01-20' }
  const credit = {
    ...row,
    name: 'Payment Thank You',
    transaction_id: 'payment',
    account_id: 'b',
    amount: -350,
    date: '2026-01-24'
  }
  const purchases = [150, 200].map((amount, i) => ({
    ...debit,
    account_id: 'b',
    amount,
    name: 'Shop',
    transaction_id: 'buy' + i
  }))
  const { rows } = await read(fixture([{ ...page, added: [credit, ...purchases, debit] }]))
  assert.deepEqual(bankPaymentPairs(rows), [[3, 0]])
  const [incoming, , , out] = rows
  for (const patch of [
    { duplicate: true },
    { accountId: out.accountId },
    { date: '2026-01-28' },
    { amount: -350.01 },
    { description: 'Capital One payment refund' },
    { description: 'Capital One payment reversal' },
    { description: 'Capital One' }
  ]) {
    assert.deepEqual(bankPaymentPairs([out, { ...incoming, ...patch }]), [])
  }
  assert.deepEqual(bankPaymentPairs([out, incoming, { ...incoming, duplicate: true }]), [])
  assert.deepEqual(bankPaymentPairs([out, incoming, out]), [])
  assert.deepEqual(bankPaymentPairs([out]), [])
})

test('ignored and deleted rows stay hidden across checks until restored or changed', async () => {
  const cache = await syncActivity(fixture(), '', true)
  const [entry] = reviewMonth(cache, '2026-01', []).rows
  const decision = { kind: 'ignored', status: 'posted', date: entry.date, amount: entry.amount }
  const decisions = { [entry.bankRef]: decision }
  const again = await syncActivity(fixture(), '', true, cache)
  assert.equal(reviewMonth(again, '2026-01', [], decisions).rows[0].ignored, true)
  assert.equal(reviewMonth(again, '2026-01', []).rows[0].ignored, false)
  for (const patch of [{ date: '2026-01-31' }, { amount: 349.99 }]) {
    const [newRow] = reviewMonth(
      { ...cache, activity: [{ ...row, ...patch }] },
      '2026-01',
      [],
      decisions
    ).rows
    assert.equal(newRow.ignored, false)
    assert.equal(newRow.previous.amount, entry.amount)
  }
  const removed = reviewMonth(
    { ...cache, activity: [], removed: ['one'] },
    '2026-01',
    [],
    decisions
  )
  assert.equal(removed.changed, 1)
  assert.equal(removed.changes[0].status, 'removed')
})
test('keep my entry resolves only the reviewed bank version and preserves category edits', async () => {
  const cache = await syncActivity(fixture(), '', true)
  const [entry] = reviewMonth(cache, '2026-01', []).rows
  const saved = { ...entry, amount: 310, itemId: 'groceries' }
  const decisions = {
    [entry.bankRef]: { kind: 'resolved', status: 'posted', date: entry.date, amount: entry.amount }
  }
  assert.equal(reviewMonth(cache, '2026-01', [saved]).changed, 1)
  const kept = reviewMonth(cache, '2026-01', [saved], decisions)
  assert.equal(kept.changed, 0)
  assert.equal(kept.changes[0].resolved, true)
  for (const patch of [{ amount: 351 }, { date: '2026-01-29' }, { pending: true }]) {
    const reopened = reviewMonth(
      { ...cache, activity: [{ ...row, ...patch }] },
      '2026-01',
      [saved],
      decisions
    )
    assert.equal(reopened.changed, 1)
    assert.equal(reopened.changes[0].lastReviewed.amount, 350)
    assert.equal(reopened.rows.length, 0)
  }
  const removed = { ...cache, activity: [], removed: ['one'] }
  assert.equal(reviewMonth(removed, '2026-01', [saved], decisions).changed, 1)
  decisions[entry.bankRef].status = 'removed'
  assert.equal(reviewMonth(removed, '2026-01', [saved], decisions).changed, 0)
  assert.equal(reviewMonth(cache, '2026-01', [saved], decisions).changed, 1)
  assert.equal(saved.itemId, 'groceries')
  assert.equal(saved.amount, 310)
})

test('platform alone cannot decide purpose or create a provider-wide rule', () => {
  for (const description of ['Cash App', 'CASHAPP', 'Zelle', 'VENMO PAYMENT', 'PayPal']) {
    for (const amount of [40, -40]) {
      const entry = { description, accountId: 'capital-one-checking', amount }
      assert.ok(needsPurpose(entry))
      assert.equal(purposeKey(entry), '')
      assert.equal(suggestItem(entry, [], []), '')
      const named = { ...entry, description: description + ' Alex' }
      assert.ok(purposeKey(named))
      assert.notEqual(purposeKey(named), purposeKey({ ...named, amount: -amount }))
      assert.notEqual(purposeKey(named), purposeKey({ ...named, accountId: 'capital-one-credit' }))
      assert.notEqual(
        purposeKey(named),
        purposeKey({ ...named, description: description + ' Robin' })
      )
    }
  }
  assert.ok(!purposeOptions(40).includes('income'))
  assert.ok(!purposeOptions(-40).includes('expense'))
  assert.ok(needsPurpose({ description: 'Online order', merchant: 'PayPal', amount: 40 }))
})

test('posting dates can drift three days but matches stay in the original budget', async () => {
  const local = {
    date: '2026-01-27',
    amount: row.amount,
    budgetMonth: '2026-01',
    description: 'Manual entry'
  }
  const [entry] = (await read(fixture(), [local])).rows
  assert.ok(entry.duplicate)
  assert.ok(canReconcile(entry, local))
  assert.ok(!canReconcile(entry, { ...local, date: '2026-01-26' }))
  assert.ok(!canReconcile(entry, { ...local, date: '2026-02-01', budgetMonth: '2026-02' }))
  assert.ok(!canReconcile(entry, { ...local, accountId: 'capital-one-credit' }))
  assert.ok(!canReconcile(entry, { ...local, amount: -row.amount }))
  assert.ok(!canReconcile(entry, { ...local, bankRef: 'existing' }))
})

test('replacement IDs and identical purchases stay available for explicit review', async () => {
  const [prior] = (await read(fixture())).rows
  const replaced = {
    ...page,
    removed: [{ transaction_id: row.transaction_id }],
    added: ['new', 'other'].map((transaction_id) => ({
      ...row,
      transaction_id,
      name: 'Reposted',
      date: '2026-01-31'
    }))
  }
  const result = await read(fixture([replaced]), [prior])
  assert.equal(result.rows.length, 2)
  assert.ok(result.rows.every((r) => r.duplicate))
  assert.equal(result.changes[0].status, 'removed')
})

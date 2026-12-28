import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

test('card payment review and undo preserve refunds and cross-month totals on disk', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'budgit-payment-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const shim = join(dir, 'electron.cjs')
  writeFileSync(
    shim,
    `exports.app = { getPath: () => __dirname, getVersion: () => '1.0.0' }
    exports.ipcMain = { on() {} }`
  )
  const outfile = join(dir, 'store.cjs')
  buildSync({
    entryPoints: ['src/main/store.ts'],
    bundle: true,
    platform: 'node',
    alias: { electron: shim },
    outfile
  })
  const require = createRequire(import.meta.url)
  const months = ['2025-12', '2026-01', '2026-02']
  const budgets = months.map((month) => ({
    month,
    allocations: [{ itemId: 'groceries', spent: 0, planned: 800, carryover: 0 }]
  }))
  writeFileSync(join(dir, 'budgit-data.json'), JSON.stringify({ migrationVersion: 2, budgets }))
  let store = require(outfile)
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  function add(date, amount, description) {
    return store.addTransaction({
      date,
      budgetMonth: date.slice(0, 7),
      itemId: 'groceries',
      amount,
      description
    })
  }
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  function check(expected) {
    const views = months.map((month) => store.getBudgetWithSpent(month))
    assert.deepEqual(
      views.map((view) => view.computed.totalSpentCategorized),
      expected
    )
    assert.deepEqual(
      views.map((view) => view.allocations[0].spent),
      expected
    )
    assert.equal(views[1].computed.totalSpentAll, expected[1] + 20)
    assert.equal(views[2].computed.totalSpentAll, 0)
    assert.deepEqual(
      store.getBudgets().map((b) => b.allocations[0].spent),
      expected
    )
    assert.deepEqual(
      store.getBudgetsWithSpent().map((b) => b.allocations[0].spent),
      expected
    )
  }
  add('2025-12-01', 42, 'Earlier purchase')
  add('2026-01-01', 350, 'Purchases')
  add('2026-01-10', -20, 'Refund')
  const debit = add('2026-01-31', 350, 'Capital One mobile payment')
  check([42, 680, 0])
  store.reviewPayment(debit.id, 'transfer')
  check([42, 330, 0])
  const credit = add('2026-02-02', -350, 'Payment Thank You')
  assert.ok(store.paymentMatches(credit.id).some((row) => row.id === debit.id))
  store.reviewPayment(credit.id, 'transfer', debit.id)
  delete require.cache[outfile]
  store = require(outfile)
  check([42, 330, 0])
  assert.equal(store.paymentMatches(debit.id)[0].id, credit.id)
  store.reviewPayment(debit.id, 'undo')
  check([42, 680, -350])
  assert.equal(store.getTransactions().length, 5)
  assert.ok(store.getTransactions().every((row) => !row.transfer))
})

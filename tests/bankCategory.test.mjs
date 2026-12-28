import test from 'node:test'
import assert from 'node:assert/strict'
import { realpathSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { runInNewContext } from 'node:vm'
import { createRequire } from 'node:module'
import { buildSync } from 'esbuild'

test('Sandbox remembers an unimported SparkFun category by transaction across restart and sync', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'budgit-review-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'plaid-sandbox.bin'), 'fixture')
  const { outputFiles } = buildSync({
    entryPoints: ['src/main/bank.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    external: ['electron', './store']
  })
  let request
  const electron = {
    app: { getPath: () => dir, commandLine: { hasSwitch: () => true } },
    ipcMain: {
      handle: (_, handler) => {
        request = handler
      }
    },
    safeStorage: {
      isEncryptionAvailable: () => true,
      encryptString: (s) => Buffer.from(s),
      decryptString: (b) => b.toString()
    }
  }
  const store = {
    getTransactions: () => [],
    getBudgetByMonth: () => undefined,
    getItems: () => [{ id: 'tools', name: 'Tools', group: 'WANTS' }],
    getLearnedMappings: () => []
  }
  const activity = ['one', 'two'].map((transaction_id) => ({
    transaction_id,
    account_id: 'checking',
    date: '2026-12-06',
    name: 'SparkFun',
    amount: 89.4,
    iso_currency_code: 'USD',
    pending: false
  }))
  const endpoints = {
    '/accounts/get': { accounts: [{ account_id: 'checking', subtype: 'checking' }] },
    '/transactions/sync': {
      added: activity,
      removed: [],
      modified: [],
      has_more: false,
      next_cursor: 'next'
    },
    '/item/get': { item: {} }
  }
  const module = { exports: {} }
  const require = createRequire(import.meta.url)
  runInNewContext(outputFiles[0].text, {
    module,
    __dirname: dir,
    process: { env: {} },
    setInterval: () => ({ unref: () => undefined }),
    AbortSignal,
    require: (id) => (id === 'electron' ? electron : id === './store' ? store : require(id)),
    fetch: async (url) => ({ ok: true, json: async () => endpoints[new URL(url).pathname] })
  })
  const frame = { url: pathToFileURL(join(dir, '../renderer/index.html')).href }
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  const call = (req) => request({ senderFrame: frame, sender: { mainFrame: frame } }, req)
  module.exports.registerBank()
  await call({ action: 'configure', mode: 'sandbox', clientId: 'client-id', secret: 'test-only' })
  const sync = { action: 'preview', month: '2026-12' }
  const { preview } = await call(sync)
  assert.equal(preview.rows[0].suggestion, '')
  const edit = {
    action: 'decide',
    batch: preview.batch,
    decision: 'category',
    index: 0,
    itemId: 'tools'
  }
  assert.ok((await call({ ...edit, itemId: 'unavailable' })).error)
  assert.equal((await call(edit)).preview.rows[0].savedItemId, 'tools')
  module.exports.registerBank()
  const next = await call(sync)
  assert.equal(next.preview.rows[0].savedItemId, 'tools')
  assert.equal(next.preview.rows[1].savedItemId, undefined)
  assert.ok((await call(edit)).error)
  await call({ ...edit, batch: next.preview.batch, itemId: '' })
  assert.equal((await call(sync)).preview.rows[0].savedItemId, '')
})

test('review validates purposes, persists them and only suggests exact, opted-in matches', async (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'budgit-purpose-')))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const shim = join(dir, 'electron.cjs')
  writeFileSync(
    shim,
    `
    exports.app={getPath:()=>__dirname,getVersion:()=>'1.0.0',commandLine:{hasSwitch:()=>false}}
    exports.ipcMain={on(){},handle(_,fn){exports.ipcMain.call=fn}}
    exports.safeStorage={isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()}
  `
  )
  const month = '2026-12'
  writeFileSync(
    join(dir, 'budgit-data.json'),
    JSON.stringify({
      migrationVersion: 2,
      budgets: [
        { month, allocations: [{ itemId: 'groceries', planned: 300, spent: 0, carryover: 0 }] }
      ]
    })
  )
  writeFileSync(join(dir, 'plaid-production.bin'), 'fixture')
  writeFileSync(
    join(dir, 'plaid-production.settings'),
    JSON.stringify({ credentials: {}, automatic: false })
  )
  const activity = [
    ['Zelle Alex', 80],
    ['Venmo Alex', -30],
    ['Cash App', 50],
    ['PayPal', -15],
    ['Zelle Alex', 90],
    ['Zelle Alex', -90],
    ['Zelle Pat', 80]
  ].map(([name, amount], i) => ({
    name,
    amount,
    transaction_id: String(i),
    account_id: 'a',
    date: month + '-10',
    pending: false,
    iso_currency_code: 'USD'
  }))
  const data = {
    '/accounts/get': {
      accounts: [{ account_id: 'a', subtype: 'checking' }],
      item: { institution_id: 'test' }
    },
    '/institutions/get_by_id': { institution: { name: 'Capital One' } },
    '/transactions/sync': {
      added: activity,
      modified: [],
      removed: [],
      has_more: false,
      next_cursor: 'next'
    },
    '/item/get': { item: {} }
  }
  const outfile = join(dir, 'bank.cjs')
  buildSync({
    stdin: {
      contents:
        "export {ipcMain} from 'electron';export * from './src/main/bank';export * from './src/main/store'",
      resolveDir: process.cwd()
    },
    bundle: true,
    platform: 'node',
    alias: { electron: shim },
    outfile,
    define: { fetch: 'mockFetch', setInterval: 'mockTimer' },
    banner: {
      js: `const mockTimer=()=>({unref(){}}),mockFetch=async url=>({ok:true,json:async()=> (${JSON.stringify(data)})[new URL(url).pathname]})`
    }
  })
  const require = createRequire(import.meta.url)
  const api = require(outfile)
  const frame = { url: pathToFileURL(join(dir, '../renderer/index.html')).href }
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  const call = (req) => api.ipcMain.call({ senderFrame: frame, sender: { mainFrame: frame } }, req)
  api.registerBank()
  const sync = { action: 'preview', month }
  const first = await call(sync)
  assert.equal(first.error, undefined)
  const edit = { action: 'decide', decision: 'purpose', batch: first.preview.batch }
  const save = {
    action: 'save',
    batch: edit.batch,
    indices: [0, 1, 2, 3],
    itemIds: ['groceries', 'groceries', '', '', '', '', ''],
    remember: [0]
  }
  assert.ok((await call(save)).error)
  assert.ok((await call({ ...edit, index: 0, purpose: 'income' })).error)
  for (const [index, purpose] of ['expense', 'reimbursement', 'transfer', 'income'].entries()) {
    assert.equal((await call({ ...edit, index, purpose })).error, undefined)
  }
  for (const index of [0, 1])
    assert.equal(
      (await call({ ...edit, index, decision: 'category', itemId: 'groceries' })).error,
      undefined
    )
  api.registerBank()
  const next = await call(sync)
  assert.equal(next.preview.rows[1].savedItemId, 'groceries')
  assert.equal(next.preview.rows[1].purpose, 'reimbursement')
  assert.equal((await call({ ...save, batch: next.preview.batch })).imported, 4)
  assert.equal(api.getBudgetWithSpent(month).computed.totalSpentCategorized, 50)
  const tx = api.getTransactions()
  assert.ok(tx[2].transfer)
  assert.equal(tx[3].purpose, 'income')
  const last = (await call(sync)).preview
  assert.equal(last.rows.length, 3)
  assert.equal(last.rows[0].suggestedPurpose, 'expense')
  assert.ok(!last.rows[1].suggestedPurpose && !last.rows[2].suggestedPurpose)
  const suggested = await call({ ...edit, batch: last.batch, index: 0, purpose: 'expense' })
  assert.equal(suggested.preview.rows[0].suggestion, 'groceries')
  api.reviewPayment(tx[2].id, 'undo')
  assert.equal(api.getTransactions()[2].purpose, undefined)
})

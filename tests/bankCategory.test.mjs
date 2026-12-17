import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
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

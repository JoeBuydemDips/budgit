import { safeStorage } from 'electron'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { BankError, type BankCache } from './plaid'

export interface BankSettings {
  // Encrypted per-environment review choices, keyed by hashed bank transaction ID.
  purposes?: Record<string, import('../shared/bank').Purpose>
  reviewItems?: Record<string, string>
  sandboxDecisions?: import('../shared/bank').BankDecisions
  user: string
  credentials?: { client_id: string; secret: string }
  link?: { token: string; renew: boolean }
  automatic: boolean
  health: 'idle' | 'ready' | 'attention' | 'renew' | 'choose'
}

export function requireKeychain(): void {
  if (
    !safeStorage.isEncryptionAvailable() ||
    (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')
  )
    throw new BankError('Unlock your secure system keychain first.')
}

export function encryptedFile<T extends BankSettings | BankCache>(path: string) {
  return {
    exists: () => existsSync(path),
    read(): T | undefined {
      if (!existsSync(path)) return
      requireKeychain()
      return JSON.parse(safeStorage.decryptString(readFileSync(path)))
    },
    write(value: T): void {
      requireKeychain()
      const tmp = path + '.' + randomUUID()
      try {
        writeFileSync(tmp, safeStorage.encryptString(JSON.stringify(value)), {
          mode: 0o600,
          flag: 'wx',
          flush: true
        })
        renameSync(tmp, path)
      } finally {
        rmSync(tmp, { force: true })
      }
    },
    clear: () => rmSync(path, { force: true })
  }
}

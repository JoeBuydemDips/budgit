import type { AccountId } from './types'

export type BankRequest =
  | { action: 'status' | 'connect' | 'finish' | 'cancel' | 'disconnect' }
  | { action: 'preview'; month: string }
  | { action: 'save'; batch: string; indices: number[] }

export interface BankRow {
  date: string
  description: string
  accountId: AccountId
  amount: number
  duplicate: boolean
}

export interface BankState {
  mode: 'sandbox' | 'production'
  configured: boolean
  connected: boolean
  linking: boolean
  error?: string
  imported?: number
  preview?: {
    batch: string
    rows: BankRow[]
    pending: number
    changed: number
    accounts: AccountId[]
  }
}

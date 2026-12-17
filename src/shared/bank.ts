import type { AccountId } from './types'

export type BankRequest =
  | { action: 'status' | 'renew' | 'connect' | 'finish' | 'cancel' | 'disconnect' }
  | { action: 'configure'; mode: BankState['mode']; clientId: string; secret: string }
  | { action: 'forget' }
  | { action: 'mode'; mode: BankState['mode'] }
  | { action: 'automatic'; enabled: boolean }
  | { action: 'accounts' }
  | { action: 'closeReview'; batch: string }
  | { action: 'summary'; month: string }
  | { action: 'preview'; cached?: boolean; refresh?: boolean; month: string; accounts?: string[] }
  | {
      action: 'save'
      batch: string
      indices: number[]
      itemIds: string[]
      matches?: string[]
      confirmedPayments?: number[]
      remember?: number[]
    }

export type BankKind = 'expense' | 'credit' | 'income' | 'refund' | 'payment' | 'transfer'
export interface BankRow {
  merchant?: string
  category?: string
  paymentHint?: boolean
  date: string
  description: string
  accountId: AccountId
  amount: number
  duplicate: boolean
}

export interface BankState {
  mode: 'sandbox' | 'production'
  sandboxOnly: boolean
  configured: boolean
  remembered: boolean
  automatic: boolean
  lastSync?: string
  bankUpdated?: string
  waiting?: number
  changed?: number
  refresh?: 'requested' | 'unavailable' | 'recent'
  paymentCount?: number
  matched?: number
  health: 'idle' | 'ready' | 'attention' | 'renew' | 'choose'
  options?: BankOption[]
  checking: boolean
  connected: boolean
  linking: boolean
  error?: string
  imported?: number
  preview?: {
    batch: string
    items: { id: string; name: string }[]
    rows: (BankRow & { suggestion: string; candidates?: { id: string; description: string }[] })[]
    pending: number
    changed: number
    accounts: AccountId[]
  }
}

export interface BankOption {
  key: string
  kind: 'checking' | 'credit card'
  label: string
  selected: boolean
}

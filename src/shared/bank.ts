import type { AccountId } from './types'

export type BankDecision = {
  kind: 'ignored' | 'resolved'
  date: string
  amount: number
  status: 'posted' | 'removed' | 'pending'
}
export type BankDecisions = Record<string, BankDecision>
export type BankChange = {
  lastReviewed?: Pick<BankDecision, 'date' | 'amount' | 'status'>
  description: string
  date: string
  amount: number
  status: BankDecision['status']
  previousDate: string
  previousAmount: number
  resolved: boolean
  archived: boolean
}

export type Purpose = 'expense' | 'income' | 'transfer' | 'gift' | 'refund' | 'reimbursement'
export type BankRequest =
  | { action: 'decide'; batch: string; index: number; decision: 'purpose'; purpose: Purpose | '' }
  | { action: 'decide'; batch: string; index: number; decision: 'category'; itemId: string }
  | {
      action: 'decide'
      batch: string
      index: number
      decision: 'ignore' | 'restore' | 'resolve' | 'reopen'
    }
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
  purpose?: Purpose
  suggestedPurpose?: Purpose
  duplicateReason?: string
  ignored?: boolean
  previous?: Pick<BankDecision, 'date' | 'amount' | 'status'>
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
    rows: (BankRow & {
      suggestion: string
      savedItemId?: string
      candidates?: { id: string; description: string; date: string }[]
    })[]
    pending: number
    changes?: BankChange[]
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

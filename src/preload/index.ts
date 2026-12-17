import type { BankRequest, BankState } from '../shared/bank'
import type { ImportChoice } from '../shared/types'
import type { PaymentDecision } from '../shared/types'
import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  BudgetItem,
  BudgetWithComputed,
  LearnedItemMapping,
  AppSettings,
  Transaction,
  Budget,
  BudgetAllocationUpdate,
  IncomeSourceUpdate,
  BudgetCategoryChange,
  Allocation,
  ChatMessage,
  ChatSession,
  AiContextMonths,
  ColumnMapping,
  CsvImportProfile,
  DateFormatPreset,
  AmountSignMode,
  PaymentRowHandling
} from '../shared/types'

// Budget API for renderer
const budgetApi = {
  bank: (req: BankRequest): Promise<BankState> => ipcRenderer.invoke('bank:request', req),
  // Settings
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  updateSettings: (settings: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:update', settings),

  // Budget Items
  getItems: (): Promise<BudgetItem[]> => ipcRenderer.invoke('items:list'),
  getLearnedMappings: (): Promise<LearnedItemMapping[]> =>
    ipcRenderer.invoke('items:getLearnedMappings'),
  addItem: (item: Omit<BudgetItem, 'id'>): Promise<BudgetItem> =>
    ipcRenderer.invoke('items:add', item),
  updateItem: (id: string, updates: Partial<BudgetItem>): Promise<BudgetItem | null> =>
    ipcRenderer.invoke('items:update', id, updates),
  deleteItem: (id: string): Promise<boolean> => ipcRenderer.invoke('items:delete', id),
  removeItemFromBudget: (month: string, itemId: string): Promise<boolean> =>
    ipcRenderer.invoke('items:remove-from-budget', month, itemId),
  cleanupOrphanedAllocations: (): Promise<{ cleanedBudgets: number; removedAllocations: number }> =>
    ipcRenderer.invoke('items:cleanup-orphaned'),
  reorderItems: (itemIds: string[]): Promise<void> => ipcRenderer.invoke('items:reorder', itemIds),

  // Budgets
  getBudget: (month: string): Promise<Budget | null> => ipcRenderer.invoke('budget:get', month),
  getBudgets: (): Promise<Budget[]> => ipcRenderer.invoke('budget:list'),
  getBudgetsWithSpent: (): Promise<Budget[]> => ipcRenderer.invoke('budget:listWithSpent'),
  getBudgetWithSpent: (month: string): Promise<BudgetWithComputed | null> =>
    ipcRenderer.invoke('budget:getWithSpent', month),
  createBudget: (month: string, incomeTotal: number, copyFromMonth?: string): Promise<Budget> =>
    ipcRenderer.invoke('budget:create', month, incomeTotal, copyFromMonth),
  addItemToBudget: (month: string, categoryId: string, name: string): Promise<BudgetItem> =>
    ipcRenderer.invoke('budget:add-item', month, categoryId, name),
  changeBudgetCategory: (month: string, change: BudgetCategoryChange): Promise<void> =>
    ipcRenderer.invoke('budget:change-category', month, change),
  updateBudgetAllocation: (
    month: string,
    itemId: string,
    changes: BudgetAllocationUpdate
  ): Promise<void> => ipcRenderer.invoke('budget:update-allocation', month, itemId, changes),
  updateBudgetIncomeSource: (
    month: string,
    sourceId: string,
    changes: IncomeSourceUpdate
  ): Promise<void> => ipcRenderer.invoke('budget:update-income-source', month, sourceId, changes),
  updateBudget: (
    month: string,
    updates: { incomeTotal?: number; allocations?: Allocation[] }
  ): Promise<Budget | null> => ipcRenderer.invoke('budget:update', month, updates),
  deleteBudget: (month: string): Promise<boolean> => ipcRenderer.invoke('budget:delete', month),
  getPreviousMonth: (month: string): Promise<string> =>
    ipcRenderer.invoke('budget:getPreviousMonth', month),
  getNextMonth: (month: string): Promise<string> =>
    ipcRenderer.invoke('budget:getNextMonth', month),

  // Transactions
  paymentMatches: (id: string): Promise<Transaction[]> =>
    ipcRenderer.invoke('transactions:matches', id),
  reviewPayment: (id: string, decision: PaymentDecision, peerId?: string): Promise<void> =>
    ipcRenderer.invoke('transactions:review', id, decision, peerId),
  getTransactions: (month: string): Promise<Transaction[]> =>
    ipcRenderer.invoke('transactions:list', month),
  addTransaction: (transaction: Omit<Transaction, 'id' | 'createdAt'>): Promise<Transaction> =>
    ipcRenderer.invoke('transactions:add', transaction),
  updateTransaction: (
    id: string,
    updates: Partial<Omit<Transaction, 'id' | 'createdAt'>>
  ): Promise<Transaction | null> => ipcRenderer.invoke('transactions:update', id, updates),
  deleteTransaction: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('transactions:delete', id),
  unassignTransaction: (id: string): Promise<Transaction | null> =>
    ipcRenderer.invoke('transactions:unassign', id),

  // CSV Import/Export
  exportBudgetsCSV: (options?: {
    months?: string[]
  }): Promise<{
    success: boolean
    filePath?: string
    error?: string
    canceled?: boolean
  }> => ipcRenderer.invoke('csv:exportBudgets', options),
  exportTransactionsCSV: (options?: {
    startDate?: string
    endDate?: string
  }): Promise<{
    success: boolean
    filePath?: string
    error?: string
    canceled?: boolean
  }> => ipcRenderer.invoke('csv:exportTransactions', options),
  exportItemsCSV: (): Promise<{
    success: boolean
    filePath?: string
    error?: string
    canceled?: boolean
  }> => ipcRenderer.invoke('csv:exportItems'),
  importBudgetsCSV: (options?: {
    targetMonth?: string
  }): Promise<{
    success: boolean
    imported: number
    skipped: number
    errors: string[]
    canceled?: boolean
  }> => ipcRenderer.invoke('csv:importBudgets', options),
  importTransactionsCSV: (options?: {
    targetMonth?: string
    format?: string
  }): Promise<{
    success: boolean
    imported: number
    skipped: number
    errors: string[]
    canceled?: boolean
  }> => ipcRenderer.invoke('csv:importTransactions', options),
  importItemsCSV: (options?: {
    mode?: 'merge' | 'replace'
  }): Promise<{
    success: boolean
    imported: number
    updated: number
    errors: string[]
    canceled?: boolean
  }> => ipcRenderer.invoke('csv:importItems', options),
  parseTransactionsCSV: (
    csvContent: string,
    options?: {
      format?: string
      defaultItemId?: string
    }
  ): Promise<{
    transactions: Array<{
      budgetMonth: string
      itemName: string
      amount: number
      description: string
      date: string
      card?: string
    }>
    errors: { row: number; message: string }[]
  }> => ipcRenderer.invoke('csv:parseTransactions', csvContent, options),

  // CSV Import Wizard (Dynamic Column Mapping)
  selectCsvFile: (): Promise<{
    success: boolean
    content?: string
    fileName?: string
    canceled?: boolean
    error?: string
  }> => ipcRenderer.invoke('csv:selectFile'),

  extractCsvHeaders: (csvContent: string): Promise<string[]> =>
    ipcRenderer.invoke('csv:extractHeaders', csvContent),

  getCsvPreviewRows: (csvContent: string, maxRows?: number): Promise<string[][]> =>
    ipcRenderer.invoke('csv:getPreviewRows', csvContent, maxRows),

  autoDetectMapping: (headers: string[]): Promise<Partial<ColumnMapping>> =>
    ipcRenderer.invoke('csv:autoDetectMapping', headers),

  parseWithMapping: (
    csvContent: string,
    mapping: ColumnMapping,
    options?: {
      dateFormat?: DateFormatPreset
      amountSignMode?: AmountSignMode
      accountId?: CsvImportProfile['accountId']
      paymentHandling?: PaymentRowHandling
      paymentKeywords?: string[]
      defaultItemId?: string
    }
  ): Promise<{
    transactions: Array<{
      budgetMonth: string
      duplicate: boolean
      itemName: string
      amount: number
      description: string
      date: string
      card?: string
    }>
    errors: { row: number; field: string; message: string }[]
    skippedPayments: number
  }> => ipcRenderer.invoke('csv:parseWithMapping', csvContent, mapping, options),

  importWithMapping: (
    csvContent: string,
    mapping: ColumnMapping,
    options?: {
      dateFormat?: DateFormatPreset
      amountSignMode?: AmountSignMode
      accountId?: CsvImportProfile['accountId']
      paymentHandling?: PaymentRowHandling
      paymentKeywords?: string[]
      targetMonth?: string
      choices?: ImportChoice[]
    }
  ): Promise<{
    success: boolean
    imported: number
    skipped: number
    errors: string[]
    skippedPayments?: number
  }> => ipcRenderer.invoke('csv:importWithMapping', csvContent, mapping, options),

  // CSV Import Profiles
  getCsvProfiles: (): Promise<CsvImportProfile[]> => ipcRenderer.invoke('csv:getProfiles'),

  getCsvProfile: (id: string): Promise<CsvImportProfile | null> =>
    ipcRenderer.invoke('csv:getProfile', id),

  addCsvProfile: (
    profile: Omit<CsvImportProfile, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<CsvImportProfile> => ipcRenderer.invoke('csv:addProfile', profile),

  updateCsvProfile: (
    id: string,
    updates: Partial<Omit<CsvImportProfile, 'id' | 'createdAt'>>
  ): Promise<CsvImportProfile | null> => ipcRenderer.invoke('csv:updateProfile', id, updates),

  deleteCsvProfile: (id: string): Promise<boolean> => ipcRenderer.invoke('csv:deleteProfile', id),

  createDefaultProfile: (
    name: string,
    headers: string[]
  ): Promise<Omit<CsvImportProfile, 'id' | 'createdAt' | 'updatedAt'>> =>
    ipcRenderer.invoke('csv:createDefaultProfile', name, headers),

  // AI Chat
  getSessions: (): Promise<ChatSession[]> => ipcRenderer.invoke('ai:getSessions'),
  getCurrentSessionId: (): Promise<string | null> => ipcRenderer.invoke('ai:getCurrentSessionId'),
  createSession: (): Promise<ChatSession> => ipcRenderer.invoke('ai:createSession'),
  getSession: (sessionId: string): Promise<ChatSession | null> =>
    ipcRenderer.invoke('ai:getSession', sessionId),
  setCurrentSession: (sessionId: string): Promise<void> =>
    ipcRenderer.invoke('ai:setCurrentSession', sessionId),
  saveChatMessage: (sessionId: string, message: ChatMessage): Promise<void> =>
    ipcRenderer.invoke('ai:saveChatMessage', sessionId, message),
  renameSession: (sessionId: string, newTitle: string): Promise<void> =>
    ipcRenderer.invoke('ai:renameSession', sessionId, newTitle),
  deleteSession: (sessionId: string): Promise<void> =>
    ipcRenderer.invoke('ai:deleteSession', sessionId),
  clearAllSessions: (): Promise<void> => ipcRenderer.invoke('ai:clearAllSessions'),
  sendChatMessage: (
    messages: { role: 'user' | 'assistant'; content: string }[],
    contextMonths: AiContextMonths
  ): void => {
    ipcRenderer.send('ai:chat-stream', { messages, contextMonths })
  },
  onChatStreamChunk: (callback: (data: { text: string }) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { text: string }): void =>
      callback(data)
    ipcRenderer.on('ai:chat-stream-chunk', handler)
    return () => ipcRenderer.removeListener('ai:chat-stream-chunk', handler)
  },
  onChatStreamEnd: (callback: () => void): (() => void) => {
    const handler = (): void => callback()
    ipcRenderer.on('ai:chat-stream-end', handler)
    return () => ipcRenderer.removeListener('ai:chat-stream-end', handler)
  },
  onChatStreamError: (callback: (data: { error: string }) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, data: { error: string }): void =>
      callback(data)
    ipcRenderer.on('ai:chat-stream-error', handler)
    return () => ipcRenderer.removeListener('ai:chat-stream-error', handler)
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', budgetApi)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = budgetApi
}

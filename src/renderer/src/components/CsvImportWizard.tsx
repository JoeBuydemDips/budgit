import { AccountSelect } from './AccountSelect'
import { accountLabels } from '../../../shared/types'
import { getBudgetDisplayItems, getBudgetCategories } from '../../../shared/budgetCategories'
import {
  inferItemFromDescription,
  getLearnedMappingsForMerchant
} from '../../../shared/categoryInference'
import { formatCurrency } from '@/lib/utils'
import type { ImportChoice, BudgetItem } from '../../../shared/types'
import { useState, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Upload,
  FileSpreadsheet,
  ArrowRight,
  ArrowLeft,
  Check,
  AlertCircle,
  Save,
  Trash2
} from 'lucide-react'
import type {
  ColumnMapping,
  CsvImportProfile,
  DateFormatPreset,
  AmountSignMode,
  PaymentRowHandling,
  Budget
} from '../../../shared/types'

interface CsvImportWizardProps {
  droppedFile?: File
  open: boolean
  onOpenChange: (open: boolean) => void
  budgets: Budget[]
  onImportComplete: (result: {
    success: boolean
    imported: number
    skipped: number
    skippedPayments?: number
    errors: string[]
  }) => void
  onRefresh: () => Promise<void>
}

type WizardStep = 'select-file' | 'map-columns' | 'configure' | 'preview' | 'import'

// Helper to format month key
function formatMonth(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

function parseMonthKey(key: string): Date {
  const [year, month] = key.split('-').map(Number)
  return new Date(year, month - 1, 1)
}

export function CsvImportWizard({
  droppedFile,
  open,
  onOpenChange,
  budgets,
  onImportComplete,
  onRefresh
}: CsvImportWizardProps) {
  // Wizard state
  const [step, setStep] = useState<WizardStep>('select-file')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // File state
  const [csvContent, setCsvContent] = useState<string>('')
  const [fileName, setFileName] = useState<string>('')
  const [headers, setHeaders] = useState<string[]>([])
  const [previewRows, setPreviewRows] = useState<string[][]>([])

  // Mapping state
  const [mapping, setMapping] = useState<ColumnMapping>({
    date: '',
    description: ''
  })

  // Configuration state
  const [dateFormat, setDateFormat] = useState<DateFormatPreset>('auto')
  const [amountSignMode, setAmountSignMode] = useState<AmountSignMode>('standard')
  const [paymentHandling, setPaymentHandling] = useState<PaymentRowHandling>('include')
  const [paymentKeywords, setPaymentKeywords] = useState<string[]>([
    'PAYMENT',
    'MOBILE PYMT',
    'PYMT',
    'CREDIT'
  ])
  const [accountId, setAccountId] = useState<CsvImportProfile['accountId']>()
  const [targetMonth, setTargetMonth] = useState<string>('csv')

  // Preview state
  const [previewTransactions, setPreviewTransactions] = useState<
    Array<{
      duplicate: boolean
      budgetMonth: string
      itemName: string
      amount: number
      description: string
      date: string
      card?: string
    }>
  >([])
  const [choices, setChoices] = useState<ImportChoice[]>([])
  const [optionsByMonth, setOptionsByMonth] = useState<Record<string, BudgetItem[]>>({})
  const [page, setPage] = useState(0)
  const [acceptErrors, setAcceptErrors] = useState(false)
  const included = choices.filter((choice) => choice.include).length
  const [parseErrors, setParseErrors] = useState<{ row: number; message: string }[]>([])
  const [skippedPayments, setSkippedPayments] = useState(0)

  // Profile state
  const [profiles, setProfiles] = useState<CsvImportProfile[]>([])
  const [selectedProfileId, setSelectedProfileId] = useState<string>('')
  const [saveProfileName, setSaveProfileName] = useState('')
  const [showSaveProfile, setShowSaveProfile] = useState(false)

  // Load profiles on mount
  useEffect(() => {
    if (open) {
      loadProfiles()
    }
  }, [open])

  const loadProfiles = async () => {
    try {
      const loadedProfiles = await window.api.getCsvProfiles()
      setProfiles(loadedProfiles)
    } catch (err) {
      console.error('Failed to load profiles:', err)
    }
  }

  // Reset wizard when closed
  useEffect(() => {
    if (!open) {
      setStep('select-file')
      setCsvContent('')
      setAccountId(undefined)
      setFileName('')
      setHeaders([])
      setPreviewRows([])
      setMapping({ date: '', description: '' })
      setDateFormat('auto')
      setAmountSignMode('standard')
      setPaymentHandling('include')
      setTargetMonth('csv')
      setPreviewTransactions([])
      setParseErrors([])
      setSkippedPayments(0)
      setSelectedProfileId('')
      setSaveProfileName('')
      setShowSaveProfile(false)
      setError(null)
    }
  }, [open])

  // Handle file selection
  const handleSelectFile = useCallback(async (file?: File) => {
    setIsLoading(true)
    setError(null)

    try {
      if (file && !file.name.toLowerCase().endsWith('.csv'))
        throw new Error('Choose a CSV statement.')
      const result = file
        ? {
            success: true,
            content: await file.text(),
            fileName: file.name,
            canceled: false,
            error: undefined
          }
        : await window.api.selectCsvFile()

      if (result.canceled) {
        setIsLoading(false)
        return
      }

      if (!result.success || !result.content) {
        setError(result.error || 'Failed to read file')
        setIsLoading(false)
        return
      }

      setCsvContent(result.content)
      setAccountId(undefined)
      setSelectedProfileId('')
      setFileName(result.fileName || 'unknown.csv')

      // Extract headers
      const extractedHeaders = await window.api.extractCsvHeaders(result.content)
      setHeaders(extractedHeaders)

      // Get preview rows
      const rows = await window.api.getCsvPreviewRows(result.content, 5)
      setPreviewRows(rows)

      // Auto-detect mapping
      const detected = await window.api.autoDetectMapping(extractedHeaders)

      // Apply detected mapping
      setMapping({
        date: detected.date || '',
        amount: detected.amount,
        debitAmount: detected.debitAmount,
        creditAmount: detected.creditAmount,
        description: detected.description || '',
        category: detected.category,
        card: detected.card,
        transactionType: detected.transactionType
      })

      const typeIndex = extractedHeaders.indexOf(detected.transactionType ?? '')
      const directional =
        typeIndex >= 0 &&
        rows.some((row) =>
          /^(debit|credit|deposit|withdrawal|dr|cr|purchase)$/i.test(row[typeIndex]?.trim())
        )
      setAmountSignMode(directional ? 'absolute-with-type' : 'standard')

      setStep('map-columns')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to select file')
    } finally {
      setIsLoading(false)
    }
  }, [])
  useEffect(() => {
    if (open && droppedFile) void handleSelectFile(droppedFile)
  }, [open, droppedFile, handleSelectFile])

  // Apply saved profile
  const applyProfile = useCallback((profile: CsvImportProfile) => {
    setAccountId(profile.accountId)
    setMapping(profile.mapping)
    setDateFormat(profile.dateFormat)
    setAmountSignMode(profile.amountSignMode)
    setPaymentHandling(profile.paymentHandling)
    setPaymentKeywords(profile.paymentKeywords)
  }, [])

  // Handle profile selection
  const handleProfileSelect = async (profileId: string) => {
    setSelectedProfileId(profileId)
    setAccountId(undefined)
    if (profileId && profileId !== 'none') {
      const profile = profiles.find((p) => p.id === profileId)
      if (profile) {
        applyProfile(profile)
      }
    }
  }

  // Save current settings as profile
  const handleSaveProfile = async () => {
    if (!saveProfileName.trim()) return

    try {
      const newProfile = await window.api.addCsvProfile({
        name: saveProfileName.trim(),
        mapping,
        dateFormat,
        amountSignMode,
        accountId,
        paymentHandling,
        paymentKeywords
      })

      setProfiles([...profiles, newProfile])
      setSelectedProfileId(newProfile.id)
      setShowSaveProfile(false)
      setSaveProfileName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile')
    }
  }

  // Delete profile
  const handleDeleteProfile = async (profileId: string) => {
    try {
      await window.api.deleteCsvProfile(profileId)
      setProfiles(profiles.filter((p) => p.id !== profileId))
      if (selectedProfileId === profileId) {
        setSelectedProfileId('')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete profile')
    }
  }

  // Validate mapping
  const isMappingValid = (): boolean => {
    if (!mapping.date || !mapping.description) return false
    if (!mapping.amount && !(mapping.debitAmount && mapping.creditAmount)) return false
    return true
  }

  // Generate preview
  const handleGeneratePreview = async () => {
    setIsLoading(true)
    setError(null)

    try {
      const result = await window.api.parseWithMapping(csvContent, mapping, {
        dateFormat,
        amountSignMode,
        accountId,
        paymentHandling,
        paymentKeywords
      })

      const [items, learned] = await Promise.all([
        window.api.getItems(),
        window.api.getLearnedMappings()
      ])
      const byMonth: Record<string, BudgetItem[]> = {}
      for (const b of budgets) {
        const active = new Set(
          getBudgetCategories(b, items)
            .filter((g) => !g.archived)
            .flatMap((g) => g.itemIds)
        )
        byMonth[b.month] = getBudgetDisplayItems(b, items).filter(
          (i) => active.has(i.id) && i.name !== 'Uncategorized'
        )
      }
      const rows = result.transactions.map((tx) => ({
        ...tx,
        budgetMonth: targetMonth === 'csv' ? tx.budgetMonth : targetMonth
      }))
      setOptionsByMonth(byMonth)
      setChoices(
        rows.map((tx) => {
          const options = byMonth[tx.budgetMonth] ?? []
          const exact = options.find((i) => i.name.toLowerCase() === tx.itemName.toLowerCase())
          const remembered = getLearnedMappingsForMerchant(tx.description, learned)
          const inferred = inferItemFromDescription(tx.description, options, learned)
          return {
            include: !tx.duplicate,
            duplicate: tx.duplicate,
            itemId:
              (remembered?.itemId === inferred ? inferred : undefined) ??
              (mapping.category ? exact?.id : undefined) ??
              inferred ??
              exact?.id ??
              ''
          }
        })
      )
      setPage(0)
      setAcceptErrors(false)
      setPreviewTransactions(rows)
      setParseErrors(result.errors.map((e) => ({ row: e.row, message: e.message })))
      setSkippedPayments(result.skippedPayments)
      setStep('preview')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse CSV')
    } finally {
      setIsLoading(false)
    }
  }

  // Execute import
  const handleImport = async () => {
    setIsLoading(true)
    setError(null)

    try {
      const result = await window.api.importWithMapping(csvContent, mapping, {
        dateFormat,
        amountSignMode,
        accountId,
        paymentHandling,
        paymentKeywords,
        choices,
        targetMonth: targetMonth !== 'csv' ? targetMonth : undefined
      })

      onImportComplete({
        success: result.success,
        imported: result.imported,
        skipped: result.skipped + parseErrors.length,
        skippedPayments: result.skippedPayments,
        errors: result.errors
      })

      if (result.success) {
        await onRefresh()
        onOpenChange(false)
      } else {
        setError(result.errors.join(', '))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import')
    } finally {
      setIsLoading(false)
    }
  }

  // Column mapping helper
  const updateMapping = (field: keyof ColumnMapping, value: string) => {
    setMapping((prev) => ({
      ...prev,
      [field]: value === '__none__' ? undefined : value || undefined
    }))
  }

  // Render step indicator
  const renderStepIndicator = () => {
    const steps: { key: WizardStep; label: string }[] = [
      { key: 'select-file', label: 'Select File' },
      { key: 'map-columns', label: 'Map Columns' },
      { key: 'configure', label: 'Configure' },
      { key: 'preview', label: 'Preview' }
    ]

    const currentIndex = steps.findIndex((s) => s.key === step)

    return (
      <div className="flex items-center justify-center gap-2 mb-6">
        {steps.map((s, i) => (
          <div key={s.key} className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                i < currentIndex
                  ? 'bg-primary text-primary-foreground'
                  : i === currentIndex
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
              }`}
            >
              {i < currentIndex ? <Check className="h-4 w-4" /> : i + 1}
            </div>
            <span
              className={`text-sm ${i === currentIndex ? 'font-medium' : 'text-muted-foreground'}`}
            >
              {s.label}
            </span>
            {i < steps.length - 1 && <ArrowRight className="h-4 w-4 text-muted-foreground" />}
          </div>
        ))}
      </div>
    )
  }

  // Render file selection step
  const renderSelectFile = () => (
    <div className="space-y-4">
      <div
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          if (event.dataTransfer.files.length === 1)
            void handleSelectFile(event.dataTransfer.files[0])
          else setError('Drop one CSV at a time.')
        }}
        className="flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-xl bg-primary/5"
      >
        <FileSpreadsheet className="h-12 w-12 text-muted-foreground mb-4" />
        <p className="text-sm text-muted-foreground mb-4">
          Drop a CSV statement here or choose a file
        </p>
        <Button onClick={() => void handleSelectFile()} disabled={isLoading}>
          <Upload className="h-4 w-4 mr-2" />
          {isLoading ? 'Loading...' : 'Select CSV File'}
        </Button>
      </div>

      {profiles.length > 0 && (
        <div className="space-y-2">
          <Label>Saved Import Profiles</Label>
          <p className="text-xs text-muted-foreground">
            Select a profile after choosing your file to apply saved column mappings
          </p>
          <div className="flex flex-wrap gap-2">
            {profiles.map((profile) => (
              <Badge key={profile.id} variant="secondary" className="text-sm">
                {profile.name}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  )

  // Render column mapping step
  const renderMapColumns = () => (
    <div className="space-y-4 max-h-[60vh] overflow-y-auto">
      {/* Profile selector */}
      {profiles.length > 0 && (
        <div className="space-y-2">
          <Label>Apply Saved Profile</Label>
          <div className="flex gap-2">
            <Select value={selectedProfileId} onValueChange={handleProfileSelect}>
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Select a profile..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No profile (manual mapping)</SelectItem>
                {profiles.map((profile) => (
                  <SelectItem key={profile.id} value={profile.id}>
                    {profile.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedProfileId && selectedProfileId !== 'none' && (
              <Button
                variant="outline"
                size="icon"
                onClick={() => handleDeleteProfile(selectedProfileId)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      )}

      <Separator />

      {/* CSV Preview */}
      <div className="space-y-2">
        <Label>CSV Preview ({fileName})</Label>
        <div className="overflow-x-auto border rounded-lg">
          <table className="w-full text-sm">
            <thead className="bg-muted">
              <tr>
                {headers.map((h, i) => (
                  <th key={i} className="px-3 py-2 text-left font-medium whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {previewRows.slice(0, 3).map((row, i) => (
                <tr key={i} className="border-t">
                  {row.map((cell, j) => (
                    <td key={j} className="px-3 py-2 whitespace-nowrap">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Separator />

      {/* Column Mappings */}
      <div className="space-y-4">
        <Label className="text-base font-semibold">Map CSV Columns</Label>

        <div className="grid grid-cols-2 gap-4">
          {/* Required: Date */}
          <div className="space-y-1">
            <Label>
              Date Column <span className="text-destructive">*</span>
            </Label>
            <Select value={mapping.date} onValueChange={(v) => updateMapping('date', v)}>
              <SelectTrigger>
                <SelectValue placeholder="Select column..." />
              </SelectTrigger>
              <SelectContent>
                {headers.map((h) => (
                  <SelectItem key={h} value={h}>
                    {h}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Required: Description */}
          <div className="space-y-1">
            <Label>
              Description Column <span className="text-destructive">*</span>
            </Label>
            <Select
              value={mapping.description}
              onValueChange={(v) => updateMapping('description', v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select column..." />
              </SelectTrigger>
              <SelectContent>
                {headers.map((h) => (
                  <SelectItem key={h} value={h}>
                    {h}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <Separator />

        <div className="space-y-2">
          <Label>Amount Columns</Label>
          <p className="text-xs text-muted-foreground">
            Use a single Amount column, OR separate Debit/Credit columns
          </p>

          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-1">
              <Label className="text-sm">Single Amount</Label>
              <Select
                value={mapping.amount || '__none__'}
                onValueChange={(v) => updateMapping('amount', v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="(optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {headers.map((h) => (
                    <SelectItem key={h} value={h}>
                      {h}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-sm">Debit Column</Label>
              <Select
                value={mapping.debitAmount || '__none__'}
                onValueChange={(v) => updateMapping('debitAmount', v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="(optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {headers.map((h) => (
                    <SelectItem key={h} value={h}>
                      {h}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-sm">Credit Column</Label>
              <Select
                value={mapping.creditAmount || '__none__'}
                onValueChange={(v) => updateMapping('creditAmount', v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="(optional)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {headers.map((h) => (
                    <SelectItem key={h} value={h}>
                      {h}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <Separator />

        <div className="grid grid-cols-3 gap-4">
          <div className="space-y-1">
            <Label>Item Column</Label>
            <Select
              value={mapping.category || '__none__'}
              onValueChange={(v) => updateMapping('category', v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="(optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">
                  No item column (auto-infer from description)
                </SelectItem>
                {headers.map((h) => (
                  <SelectItem key={h} value={h}>
                    {h}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              If your CSV has no item, we&apos;ll try to infer it from the description
            </p>
          </div>

          <div className="space-y-1">
            <Label>Card/Account Column</Label>
            <Select
              value={mapping.card || '__none__'}
              onValueChange={(v) => updateMapping('card', v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="(optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None</SelectItem>
                {headers.map((h) => (
                  <SelectItem key={h} value={h}>
                    {h}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label>Transaction Type</Label>
            <Select
              value={mapping.transactionType || '__none__'}
              onValueChange={(v) => updateMapping('transactionType', v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="(optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None</SelectItem>
                {headers.map((h) => (
                  <SelectItem key={h} value={h}>
                    {h}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              For bank statements with Credit/Debit type
            </p>
          </div>
        </div>
      </div>
    </div>
  )

  // Render configuration step
  const renderConfigure = () => (
    <div className="space-y-6">
      <AccountSelect value={accountId} onChange={setAccountId} statement />
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Date Format</Label>
          <Select value={dateFormat} onValueChange={(v) => setDateFormat(v as DateFormatPreset)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Auto-detect</SelectItem>
              <SelectItem value="MM/DD/YY">MM/DD/YY (01/30/26)</SelectItem>
              <SelectItem value="MM/DD/YYYY">MM/DD/YYYY (01/30/2026)</SelectItem>
              <SelectItem value="YYYY-MM-DD">YYYY-MM-DD (2026-01-30)</SelectItem>
              <SelectItem value="DD/MM/YYYY">DD/MM/YYYY (30/01/2026)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Amount Sign Mode</Label>
          <Select
            value={amountSignMode}
            onValueChange={(v) => setAmountSignMode(v as AmountSignMode)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="standard">Standard (+ expense, - income)</SelectItem>
              <SelectItem value="inverted">Inverted (- expense, + income)</SelectItem>
              <SelectItem value="absolute-with-type">Use Transaction Type column</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {amountSignMode === 'standard' && 'Positive amounts are expenses, negative are income'}
            {amountSignMode === 'inverted' && 'Negative amounts are expenses, positive are income'}
            {amountSignMode === 'absolute-with-type' &&
              'Uses Transaction Type column to determine expense/income'}
          </p>
        </div>
      </div>

      <Separator />

      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Payment Row Handling</Label>
          <Select
            value={paymentHandling}
            onValueChange={(v) => setPaymentHandling(v as PaymentRowHandling)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="skip">Skip payment rows</SelectItem>
              <SelectItem value="income">Import as income</SelectItem>
              <SelectItem value="include">Include as-is</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {paymentHandling === 'skip' &&
              'Matching payments will be skipped. Choose Include as-is to review both sides of card payments.'}
            {paymentHandling === 'income' && 'Payment rows will be imported as income'}
            {paymentHandling === 'include' &&
              'Keep both sides of card payments for review in Transactions.'}
          </p>
        </div>

        {paymentHandling !== 'include' && (
          <div className="space-y-2">
            <Label>Payment Keywords</Label>
            <Input
              value={paymentKeywords.join(', ')}
              onChange={(e) =>
                setPaymentKeywords(
                  e.target.value
                    .split(',')
                    .map((k) => k.trim())
                    .filter(Boolean)
                )
              }
              placeholder="PAYMENT, CREDIT, PYMT..."
            />
            <p className="text-xs text-muted-foreground">
              Comma-separated keywords to identify payment rows
            </p>
          </div>
        )}
      </div>

      <Separator />

      <div className="space-y-2">
        <Label>Target Budget Month</Label>
        <Select value={targetMonth} onValueChange={setTargetMonth}>
          <SelectTrigger>
            <SelectValue placeholder="Use months from CSV file" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="csv">Use months from CSV file</SelectItem>
            {[...budgets]
              .sort((a, b) => b.month.localeCompare(a.month))
              .map((budget) => (
                <SelectItem key={budget.month} value={budget.month}>
                  {formatMonth(parseMonthKey(budget.month))}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          {targetMonth === 'csv'
            ? 'Each transaction will be assigned to its budget month based on date'
            : `All transactions will be imported to ${formatMonth(parseMonthKey(targetMonth))}`}
        </p>
      </div>

      <Separator />

      {/* Save Profile */}
      <div className="space-y-2">
        {!showSaveProfile ? (
          <Button variant="outline" onClick={() => setShowSaveProfile(true)}>
            <Save className="h-4 w-4 mr-2" />
            Save as Profile
          </Button>
        ) : (
          <div className="flex gap-2">
            <Input
              placeholder="Profile name (e.g., Chase Credit Card)"
              value={saveProfileName}
              onChange={(e) => setSaveProfileName(e.target.value)}
            />
            <Button onClick={handleSaveProfile} disabled={!saveProfileName.trim()}>
              Save
            </Button>
            <Button variant="outline" onClick={() => setShowSaveProfile(false)}>
              Cancel
            </Button>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Save your column mappings and settings for future imports from this bank
        </p>
      </div>
    </div>
  )

  const pageSize = 20
  const renderPreview = () => (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-3 rounded-xl bg-muted p-3">
        <strong>{included} selected</strong>
        {accountId && <span>{accountLabels[accountId]}</span>}
        <span>{choices.filter((c) => c.duplicate).length} possible duplicates</span>
        <span>{choices.filter((c) => c.include && !c.itemId).length} uncategorized</span>
        <span>{skippedPayments} payments skipped</span>
      </div>
      {parseErrors.length > 0 && (
        <div className="rounded-xl border border-amber-500/40 p-3">
          <details>
            <summary className="cursor-pointer">
              {parseErrors.length} invalid rows · see details
            </summary>
            {parseErrors.map((e, i) => (
              <p key={i} className="text-xs">
                Row {e.row} · {e.message}
              </p>
            ))}
          </details>
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={acceptErrors}
              onChange={(e) => setAcceptErrors(e.target.checked)}
            />
            Skip invalid rows and import the selected entries
          </label>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Possible duplicates start unchecked. Select one only if it is a separate transaction. Review
        suggested items before importing.
      </p>
      <div className="max-h-[40vh] overflow-auto rounded-xl border">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-muted text-xs">
            <tr>
              {['Keep', 'Date / budget', 'Description', 'Amount', 'Budget item'].map((h) => (
                <th key={h} className="p-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {previewTransactions.slice(page * pageSize, (page + 1) * pageSize).map((tx, index) => {
              const i = page * pageSize + index
              const choice = choices[i]
              const options = optionsByMonth[tx.budgetMonth]
              function change(update: Partial<ImportChoice>) {
                setChoices((prev) => prev.map((c, n) => (n === i ? { ...c, ...update } : c)))
              }
              return (
                <tr key={i} className="hover:bg-muted/40">
                  <td className="p-2">
                    <input
                      aria-label={'Include ' + tx.description + ' ' + tx.date}
                      type="checkbox"
                      checked={choice.include}
                      onChange={(e) => change({ include: e.target.checked, remember: undefined })}
                    />
                  </td>
                  <td className="whitespace-nowrap p-2">
                    {tx.date}
                    <p className="text-xs text-muted-foreground">
                      {tx.budgetMonth}
                      {!options && ' · No plan'}
                    </p>
                  </td>
                  <td className="max-w-56 p-2 wrap-anywhere">
                    {tx.description || 'No description'}
                    {tx.card && <p className="text-xs text-muted-foreground">{tx.card}</p>}
                    {tx.duplicate && <Badge variant="outline">Possible duplicate</Badge>}
                  </td>
                  <td className="p-2 text-right tabular-nums">
                    {formatCurrency(Math.abs(tx.amount))}
                    <p className="text-xs text-muted-foreground">
                      {tx.amount < 0 ? 'Credit' : 'Outflow'}
                    </p>
                  </td>
                  <td className="p-2">
                    <select
                      aria-label={'Budget item for ' + tx.description}
                      className="w-40 rounded-lg border bg-background p-2 text-xs"
                      disabled={!choice.include || !options}
                      value={choice.itemId}
                      onChange={(e) => change({ itemId: e.target.value, remember: false })}
                    >
                      <option value="">Uncategorized</option>
                      {options?.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                    {choice.include &&
                      choice.itemId &&
                      choice.remember !== undefined &&
                      tx.description.trim() && (
                        <label className="mt-1 flex items-center gap-1 text-xs">
                          <input
                            type="checkbox"
                            checked={choice.remember}
                            onChange={(e) => change({ remember: e.target.checked })}
                          />
                          Remember merchant
                        </label>
                      )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {choices.length > pageSize && (
        <div className="flex items-center justify-between">
          <Button size="sm" variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          Page {page + 1} of {Math.ceil(choices.length / pageSize)}
          <Button
            size="sm"
            variant="outline"
            disabled={(page + 1) * pageSize >= choices.length}
            onClick={() => setPage(page + 1)}
          >
            Next page
          </Button>
        </div>
      )}
    </div>
  )

  // Render current step content
  const renderStepContent = () => {
    switch (step) {
      case 'select-file':
        return renderSelectFile()
      case 'map-columns':
        return renderMapColumns()
      case 'configure':
        return renderConfigure()
      case 'preview':
        return renderPreview()
      default:
        return null
    }
  }

  // Navigation buttons
  const renderNavigation = () => {
    const canGoBack = step !== 'select-file'
    const canGoNext =
      step === 'map-columns' ? isMappingValid() : step === 'configure' || step === 'preview'

    return (
      <DialogFooter className="flex justify-between">
        <div>
          {canGoBack && (
            <Button
              variant="outline"
              onClick={() => {
                if (step === 'map-columns') setStep('select-file')
                else if (step === 'configure') setStep('map-columns')
                else if (step === 'preview') setStep('configure')
              }}
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {step === 'preview' ? (
            <Button
              onClick={handleImport}
              disabled={isLoading || !included || (parseErrors.length > 0 && !acceptErrors)}
            >
              {isLoading ? 'Importing...' : `Import ${included} Transactions`}
            </Button>
          ) : step !== 'select-file' ? (
            <Button
              onClick={() => {
                if (step === 'map-columns') setStep('configure')
                else if (step === 'configure') handleGeneratePreview()
              }}
              disabled={!canGoNext || isLoading}
            >
              {isLoading ? 'Loading...' : 'Next'}
              <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          ) : null}
        </div>
      </DialogFooter>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import Transactions</DialogTitle>
          <DialogDescription>
            Import transactions from any CSV file with flexible column mapping
          </DialogDescription>
        </DialogHeader>

        {renderStepIndicator()}

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-destructive/10 text-destructive">
            <AlertCircle className="h-4 w-4" />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {renderStepContent()}

        {step !== 'select-file' && renderNavigation()}
      </DialogContent>
    </Dialog>
  )
}

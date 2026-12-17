import { accountLabels, type AccountId } from '../../../shared/types'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

interface AccountSelectProps {
  value?: AccountId
  onChange: (value?: AccountId) => void
  statement?: boolean
}

export function AccountSelect({ value, onChange, statement }: AccountSelectProps) {
  return (
    <div className="space-y-2">
      <Label htmlFor="source-account">
        {statement ? 'Statement account' : 'Account'} (optional)
      </Label>
      <Select
        value={value ?? 'none'}
        onValueChange={(id) => onChange(id === 'none' ? undefined : (id as AccountId))}
      >
        <SelectTrigger id="source-account" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">Unspecified</SelectItem>
          {Object.entries(accountLabels).map(([id, label]) => (
            <SelectItem key={id} value={id}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {statement && (
        <p className="text-xs text-muted-foreground">
          Applies to every row in this file. Import checking and credit card statements separately
          to match payments.
        </p>
      )}
    </div>
  )
}

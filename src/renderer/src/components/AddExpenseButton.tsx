import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AddExpenseButtonProps {
  onRequestExpense: (itemId?: string) => void
  itemId?: string
  size?: 'sm' | 'default'
  className?: string
}

export function AddExpenseButton({
  onRequestExpense,
  itemId,
  size,
  className
}: AddExpenseButtonProps) {
  return (
    <Button
      type="button"
      size={size}
      className={className}
      onClick={() => onRequestExpense(itemId)}
    >
      <Plus aria-hidden="true" /> Add expense
    </Button>
  )
}

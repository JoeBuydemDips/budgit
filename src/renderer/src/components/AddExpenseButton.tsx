import type { BudgetItem } from '../../../shared/types'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AddExpenseButtonProps {
  onRequestExpense: (itemId?: string) => void
  item?: Pick<BudgetItem, 'id' | 'name'>
  size?: 'sm' | 'default'
  className?: string
}

export function AddExpenseButton({
  onRequestExpense,
  item,
  size,
  className
}: AddExpenseButtonProps) {
  return (
    <Button
      type="button"
      variant={item ? 'secondary' : 'default'}
      size={size}
      className={className}
      onClick={() => onRequestExpense(item?.id)}
    >
      <Plus aria-hidden="true" />
      <span className="truncate">{item ? `Record expense for ${item.name}` : 'Add expense'}</span>
    </Button>
  )
}

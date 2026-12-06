import * as Menu from '@radix-ui/react-dropdown-menu'
import { ChevronRight, Ellipsis } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface BudgetRowAction {
  id?: string
  label: string
  onSelect: () => void
  destructive?: boolean
}

const menuClass =
  'z-50 min-w-40 rounded-lg border bg-popover p-1 text-sm text-popover-foreground shadow-md'
const itemClass =
  'flex cursor-default select-none items-center justify-between gap-3 rounded-md px-2.5 py-1.5 outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground'

export function BudgetRowMenu({
  label,
  actions,
  moveTo
}: {
  label: string
  actions: BudgetRowAction[]
  moveTo?: BudgetRowAction[]
}) {
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <Button
          aria-label={label}
          variant="ghost"
          size="icon"
          className="size-8 text-muted-foreground"
        >
          <Ellipsis aria-hidden="true" />
        </Button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={5} className={menuClass}>
          {moveTo && moveTo.length > 0 && (
            <Menu.Sub>
              <Menu.SubTrigger className={itemClass}>
                Move to category
                <ChevronRight aria-hidden="true" className="size-4" />
              </Menu.SubTrigger>
              <Menu.Portal>
                <Menu.SubContent
                  sideOffset={5}
                  className={cn(
                    menuClass,
                    'max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] max-w-64 overflow-auto'
                  )}
                >
                  {moveTo.map((action) => (
                    <Menu.Item
                      key={action.id ?? action.label}
                      className={itemClass}
                      onSelect={action.onSelect}
                    >
                      {action.label}
                    </Menu.Item>
                  ))}
                </Menu.SubContent>
              </Menu.Portal>
            </Menu.Sub>
          )}
          {actions.map((action) => (
            <Menu.Item
              key={action.label}
              className={cn(itemClass, action.destructive && 'text-destructive')}
              onSelect={action.onSelect}
            >
              {action.label}
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}

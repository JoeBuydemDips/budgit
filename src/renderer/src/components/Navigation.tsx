import {
  CalendarRange,
  LayoutDashboard,
  PiggyBank,
  Receipt,
  Settings,
  PanelLeftOpen,
  PanelLeftClose,
  Wallet,
  Sparkles
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export type ViewType = 'dashboard' | 'budget' | 'transactions' | 'insights' | 'settings'

interface NavigationProps {
  currentView: ViewType
  onViewChange: (view: ViewType) => void
  collapsed: boolean
  onToggleCollapse: () => void
  onOpenBudgets: () => void
}

const navItems: {
  id: ViewType
  label: string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'budget', label: 'Budget', icon: PiggyBank },
  { id: 'transactions', label: 'Transactions', icon: Receipt },
  { id: 'insights', label: 'AI Coach', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Settings }
]

export function Navigation({
  currentView,
  onViewChange,
  collapsed,
  onToggleCollapse,
  onOpenBudgets
}: NavigationProps) {
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar'
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose

  return (
    <>
      <TooltipProvider delayDuration={250}>
        <aside
          className={cn(
            'hidden h-full shrink-0 flex-col border-r bg-card/85 md:flex motion-safe:transition-[width] motion-safe:duration-200',
            collapsed ? 'w-[72px]' : 'w-56'
          )}
        >
          <div
            className={cn(
              'app-region-drag flex shrink-0 px-3 pb-4 pt-11',
              collapsed ? 'flex-col items-center gap-2.5' : 'items-center gap-2'
            )}
          >
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Wallet aria-hidden="true" className="size-5" />
            </div>
            {!collapsed && <p className="min-w-0 flex-1 truncate text-lg font-bold">Budgit</p>}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="app-region-no-drag size-9 shrink-0 text-muted-foreground"
                  onClick={onToggleCollapse}
                  aria-label={toggleLabel}
                  aria-expanded={!collapsed}
                >
                  <ToggleIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={8}>
                {toggleLabel}
              </TooltipContent>
            </Tooltip>
          </div>

          <nav
            aria-label="Main navigation"
            className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 p-1"
          >
            {navItems.map(({ id, label, icon: Icon }) => {
              const isActive = currentView === id
              const button = (
                <Button
                  key={id}
                  variant="ghost"
                  className={cn(
                    'h-10 w-full min-w-0 transition-colors',
                    collapsed ? 'justify-center px-0' : 'justify-start gap-3 px-3',
                    isActive
                      ? 'bg-primary/10 font-semibold text-primary hover:bg-primary/15 hover:text-primary'
                      : 'text-muted-foreground'
                  )}
                  onClick={() => onViewChange(id)}
                  aria-label={label}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon className="size-4 shrink-0" />
                  {!collapsed && <span className="min-w-0 truncate">{label}</span>}
                </Button>
              )

              return collapsed ? (
                <Tooltip key={id}>
                  <TooltipTrigger asChild>{button}</TooltipTrigger>
                  <TooltipContent side="right" sideOffset={10}>
                    {label}
                  </TooltipContent>
                </Tooltip>
              ) : (
                button
              )
            })}
          </nav>

          <div className="shrink-0 border-t p-3">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  className={cn(
                    'h-10 w-full min-w-0',
                    collapsed ? 'justify-center px-0' : 'justify-start gap-3 px-3'
                  )}
                  onClick={onOpenBudgets}
                  aria-label="Manage budgets"
                >
                  <CalendarRange aria-hidden="true" className="size-4 shrink-0" />
                  {!collapsed && <span className="min-w-0 truncate">Manage budgets</span>}
                </Button>
              </TooltipTrigger>
              {collapsed && (
                <TooltipContent side="right" sideOffset={10}>
                  Manage budgets
                </TooltipContent>
              )}
            </Tooltip>
          </div>
        </aside>
      </TooltipProvider>

      <nav
        aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-50 grid h-16 grid-cols-5 gap-1 border-t bg-background/95 px-2 py-1 backdrop-blur-xl md:hidden"
      >
        {navItems.map(({ id, label, icon: Icon }) => {
          const isActive = currentView === id
          return (
            <Button
              key={id}
              variant="ghost"
              className={cn(
                'flex h-full min-w-0 flex-col gap-1 overflow-hidden rounded-lg px-1 py-1 transition-colors',
                isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground'
              )}
              onClick={() => onViewChange(id)}
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon className="size-4 shrink-0" />
              <span className="w-full truncate text-[10px]">{label}</span>
            </Button>
          )
        })}
      </nav>
    </>
  )
}

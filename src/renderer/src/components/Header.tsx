import { ArrowLeft, ArrowRight, CalendarDays, CalendarRange } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/theme-toggle'
import { cn, formatMonth, parseMonthKey } from '@/lib/utils'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

interface HeaderProps {
  title: string
  currentMonth: string
  savedMonths: string[]
  onSelectMonth: (month: string) => void
  onPreviousMonth: () => void
  onNextMonth: () => void
  onOpenBudgets: () => void
  showMonthNav?: boolean
}

export function Header({
  title,
  currentMonth,
  savedMonths,
  onSelectMonth,
  onPreviousMonth,
  onNextMonth,
  onOpenBudgets,
  showMonthNav = true
}: HeaderProps) {
  const months = [...new Set([currentMonth, ...savedMonths])].sort((a, b) => b.localeCompare(a))

  return (
    <header className="app-region-drag sticky top-0 z-30 shrink-0 border-b bg-background/90 backdrop-blur-xl">
      <div
        className={cn(
          'mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 px-4 md:px-6',
          showMonthNav ? 'gap-y-2 pb-3 pt-2 md:h-16 md:py-0' : 'h-14 md:h-16'
        )}
      >
        <div className="col-start-1 col-span-2 row-start-1 min-w-0 md:col-span-1">
          <span className="block truncate text-sm font-semibold">{title}</span>
        </div>

        {showMonthNav && (
          <div className="app-region-no-drag col-span-3 row-start-2 flex min-w-0 items-center justify-center gap-2 md:col-start-2 md:col-span-1 md:row-start-1">
            <Select value={currentMonth} onValueChange={onSelectMonth}>
              <SelectTrigger
                aria-label="Choose budget month"
                showIndicator={false}
                className="h-9 w-48 max-w-full min-w-0 justify-start gap-2.5 rounded-lg bg-card px-3 font-semibold hover:bg-muted data-[state=open]:bg-muted"
              >
                <CalendarDays
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-[min(22rem,var(--radix-select-content-available-height))] rounded-lg">
                <SelectGroup>
                  <SelectLabel className="pl-3 text-xs text-muted-foreground">
                    Budget months
                  </SelectLabel>
                  {months.map((month) => (
                    <SelectItem key={month} value={month}>
                      {formatMonth(parseMonthKey(month))}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <div className="flex shrink-0 rounded-lg border bg-card">
              <Button
                variant="ghost"
                size="icon"
                className="h-[34px] w-9 rounded-r-none"
                onClick={onPreviousMonth}
                aria-label="Previous month"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-[34px] w-9 rounded-l-none border-l"
                onClick={onNextMonth}
                aria-label="Next month"
              >
                <ArrowRight aria-hidden="true" className="size-4" />
              </Button>
            </div>
          </div>
        )}

        <div className="app-region-no-drag col-start-3 row-start-1 flex items-center justify-self-end gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-9 md:hidden"
            onClick={onOpenBudgets}
            aria-label="Manage budgets"
          >
            <CalendarRange aria-hidden="true" />
          </Button>
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}

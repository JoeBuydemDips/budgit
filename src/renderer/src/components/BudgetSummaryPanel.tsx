import { useState } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts'
import { Receipt } from 'lucide-react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/lib/utils'
import type { BudgetCategory, BudgetItem, Transaction } from '../../../shared/types'
import { getBudgetItemColor } from '../../../shared/budgetCategories'

interface BudgetSummaryPanelProps {
  incomeTotal: number
  totalPlanned: number
  totalSpent: number
  leftToBudget: number
  categoryBreakdown: {
    group: string
    color: string
    label: string
    planned: number
    spent: number
    percentage: number
  }[]
  transactions: Transaction[]
  items: BudgetItem[]
  categoriesByItem: Map<string, BudgetCategory>
  currentMonth: string
}

export function BudgetSummaryPanel({
  incomeTotal,
  leftToBudget,
  categoryBreakdown,
  transactions,
  items,
  categoriesByItem
}: BudgetSummaryPanelProps): React.JSX.Element {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  // Data for donut chart
  const chartData = categoryBreakdown
    .filter((c) => c.planned > 0)
    .map((c) => ({
      name: c.label,
      value: c.planned,
      color: c.color
    }))

  // Get hovered segment data for center display
  const hoveredData = activeIndex !== null ? chartData[activeIndex] : null

  // Recent transactions (last 10)
  const recentTransactions = [...(transactions || [])]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 10)

  return (
    <Card className="h-full border-l-0 rounded-l-none">
      <Tabs defaultValue="summary" className="h-full flex flex-col">
        <CardHeader className="p-5 pb-2">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="summary" className="text-sm">
              Summary
            </TabsTrigger>
            <TabsTrigger value="transactions" className="text-sm">
              Transactions
            </TabsTrigger>
          </TabsList>
        </CardHeader>

        <CardContent className="flex-1 overflow-auto px-5 pb-5">
          <TabsContent value="summary" className="mt-0 space-y-6">
            {/* Donut Chart */}
            <div className="relative">
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={90}
                    paddingAngle={2}
                    dataKey="value"
                    stroke="none"
                    onMouseLeave={() => setActiveIndex(null)}
                  >
                    {chartData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.color}
                        onMouseEnter={() => setActiveIndex(index)}
                        style={{
                          cursor: 'pointer',
                          transform: activeIndex === index ? 'scale(1.08)' : 'scale(1)',
                          transformOrigin: 'center',
                          transition: 'transform 0.2s ease, filter 0.2s ease',
                          filter:
                            activeIndex === index
                              ? 'drop-shadow(0 4px 8px rgba(0, 0, 0, 0.3))'
                              : 'none'
                        }}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              {/* Center text - shows hovered segment or income */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                {hoveredData ? (
                  <>
                    <span
                      className="text-[10px] font-medium uppercase tracking-wide transition-all duration-200"
                      style={{ color: hoveredData.color }}
                    >
                      {hoveredData.name}
                    </span>
                    <span
                      className="text-lg font-bold transition-all duration-200"
                      style={{ color: hoveredData.color }}
                    >
                      {formatCurrency(hoveredData.value)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-[10px] text-muted-foreground uppercase tracking-wide">
                      Income
                    </span>
                    <span className="text-lg font-bold">{formatCurrency(incomeTotal)}</span>
                  </>
                )}
              </div>
            </div>

            {/* Category Breakdown Table */}
            <div className="space-y-1">
              <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_2.25rem] gap-2 border-b px-1 pb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                <span>Category</span>
                <span className="text-right">Planned</span>
                <span className="text-right">Spent</span>
                <span className="text-right">%</span>
              </div>
              {categoryBreakdown.map((cat) => (
                <div
                  key={cat.group}
                  className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_2.25rem] items-center gap-2 rounded-md px-1 py-2 text-sm transition-colors hover:bg-muted/50"
                >
                  <span
                    className="font-medium truncate min-w-0"
                    style={{ color: cat.color }}
                    title={cat.label}
                  >
                    {cat.label}
                  </span>
                  <span className="text-right text-xs text-muted-foreground tabular-nums">
                    {formatCurrency(cat.planned)}
                  </span>
                  <span className="text-right text-xs font-medium tabular-nums">
                    {formatCurrency(cat.spent)}
                  </span>
                  <span className="text-right text-xs text-muted-foreground tabular-nums">
                    ({cat.percentage.toFixed(0)}%)
                  </span>
                </div>
              ))}
            </div>

            {/* Left to Budget Summary */}
            <div className="pt-4 border-t">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Left to Budget</span>
                <Badge
                  variant={
                    leftToBudget === 0 ? 'success' : leftToBudget > 0 ? 'warning' : 'destructive'
                  }
                  className="text-sm"
                >
                  {formatCurrency(leftToBudget)}
                </Badge>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="transactions" className="mt-0">
            {recentTransactions.length === 0 ? (
              <div className="text-center py-12">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-muted mb-3">
                  <Receipt className="h-6 w-6 text-muted-foreground" />
                </div>
                <p className="font-medium">No transactions yet</p>
                <p className="text-sm text-muted-foreground mt-1">Add expenses to see them here</p>
              </div>
            ) : (
              <div className="space-y-1">
                {recentTransactions.map((tx) => {
                  const item = items.find((c) => c.id === tx.itemId)
                  const itemColor = getBudgetItemColor(item, categoriesByItem) ?? '#888'
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center gap-3 py-3 px-3 hover:bg-muted/50 rounded-lg transition-colors"
                    >
                      {/* Color indicator */}
                      <div
                        className="w-1 h-10 rounded-full flex-shrink-0"
                        style={{ backgroundColor: itemColor }}
                      />

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {tx.description || item?.name || 'Expense'}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {item?.name} •{' '}
                          {new Date(tx.date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric'
                          })}
                        </p>
                      </div>

                      {/* Amount */}
                      <span
                        className={`text-sm font-semibold tabular-nums ${
                          tx.amount >= 0 ? 'text-red-600' : 'text-green-600'
                        }`}
                      >
                        {tx.amount >= 0 ? '-' : '+'}
                        {formatCurrency(Math.abs(tx.amount))}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </TabsContent>
        </CardContent>
      </Tabs>
    </Card>
  )
}

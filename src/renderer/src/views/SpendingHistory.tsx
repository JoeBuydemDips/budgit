import { useEffect, useState } from 'react'
import {
  ComposedChart,
  Area,
  ReferenceDot,
  CartesianGrid,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer
} from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatCurrency, getMonthKey, parseMonthKey } from '@/lib/utils'
import type { Budget, Transaction } from '../../../shared/types'

function totals(month: string, transactions: Transaction[]) {
  const date = parseMonthKey(month)
  const length = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  const days = Array<number>(length).fill(0)
  for (const t of transactions) {
    if (t.amount > 0 && t.date.startsWith(month + '-')) {
      const index = Number(t.date.slice(8, 10)) - 1
      if (index >= 0 && index < length) days[index] += t.amount
    }
  }
  for (let i = 1; i < length; i++) days[i] += days[i - 1]
  return days
}

type Props = { budget: Budget; budgets: Budget[]; transactions: Transaction[]; limit: number }
export function SpendingHistory({ budget, budgets, transactions, limit }: Props) {
  const { month } = budget
  const [history, setHistory] = useState<Record<string, Transaction[]> | null>(null)
  const [failed, setFailed] = useState(false)
  const start = parseMonthKey(month)
  const months = Array.from({ length: 6 }, (_, i) =>
    getMonthKey(new Date(start.getFullYear(), start.getMonth() + i - 5, 1))
  )
  const saved = months.filter((key) => budgets.some((b) => b.month === key))
  const previous = months[4]
  const keys = saved.filter((key) => key !== month).join(',')
  useEffect(() => {
    let active = true
    const requests = keys
      ? keys
          .split(',')
          .map(
            async (key) =>
              [key, (await window.api.getTransactions(key)).filter((t) => !t.transfer)] as const
          )
      : []
    Promise.all(requests)
      .then((entries) => {
        if (active) setHistory(Object.fromEntries(entries))
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [keys])
  const now = new Date()
  const today = getMonthKey(now)
  const current = totals(month, transactions)
  const prior = history?.[previous] ? totals(previous, history[previous]) : null
  const end = month === today ? now.getDate() : month < today ? current.length : 0
  const data = current.map((amount, i) => ({
    day: i + 1,
    selected: i < end ? amount : null,
    previous: prior?.[i]
  }))
  const cutoff = Math.min(end, prior?.length ?? 0)
  const diff = cutoff ? Math.round((current[cutoff - 1] - prior![cutoff - 1]) * 100) / 100 : 0
  const rows = saved
    .filter((key) => key <= today)
    .map((key) => {
      const tx = key === month ? transactions : history?.[key]
      return {
        key,
        income: budgets.find((b) => b.month === key)!.incomeTotal,
        spent: tx?.reduce((n, t) => n + Math.max(0, t.amount), 0)
      }
    })
  const scale = Math.max(1, ...rows.flatMap((r) => [r.income, r.spent ?? 0]))
  const label = (key: string) =>
    parseMonthKey(key).toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
  return (
    <div className="min-w-0 space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Spending over time</CardTitle>
          <CardDescription>
            Running total by day · Dotted line marks the plan of {formatCurrency(limit)}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {!end ? (
            'Tracking starts when the month begins.'
          ) : (
            <>
              <div className="flex gap-4">
                <span className="text-primary">━ {label(month)}</span>
                {prior && <span>┄ {label(previous)}</span>}
              </div>
              <ResponsiveContainer width="100%" height={190}>
                <ComposedChart data={data} margin={{ top: 10, right: 16, bottom: 4 }}>
                  <defs>
                    <linearGradient id="spendingFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.18} />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="hsl(var(--border))"
                    strokeDasharray="3 5"
                  />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: 'hsl(var(--muted-foreground))' }}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    width={56}
                    tick={{ fill: 'hsl(var(--muted-foreground))' }}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) =>
                      '$' + Number(v).toLocaleString('en-US', { notation: 'compact' })
                    }
                  />
                  <Tooltip
                    labelFormatter={(day) => 'Day ' + day}
                    formatter={(v) => formatCurrency(Number(v))}
                    contentStyle={{
                      background: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      boxShadow: '0 6px 24px rgb(0 0 0 / 0.12)',
                      borderRadius: 12
                    }}
                  />
                  <ReferenceLine
                    y={limit}
                    ifOverflow="extendDomain"
                    stroke="hsl(var(--muted-foreground))"
                    strokeDasharray="2 4"
                  />
                  {prior && (
                    <Line
                      dataKey="previous"
                      name={label(previous)}
                      stroke="hsl(var(--muted-foreground))"
                      strokeDasharray="6 4"
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                  <Area
                    fill="url(#spendingFill)"
                    dataKey="selected"
                    name={label(month)}
                    stroke="hsl(var(--primary))"
                    strokeWidth={3}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <ReferenceDot
                    x={end}
                    y={current[end - 1]}
                    r={5}
                    fill="hsl(var(--primary))"
                    stroke="hsl(var(--card))"
                    strokeWidth={2}
                  />
                </ComposedChart>
              </ResponsiveContainer>
              <p className="rounded-xl bg-primary/[0.07] p-3 leading-relaxed">
                Through day {end}, you spent <strong>{formatCurrency(current[end - 1])}</strong>.{' '}
                {cutoff > 0 && (
                  <>
                    By day {cutoff}, spending was{' '}
                    {diff === 0
                      ? 'the same as'
                      : formatCurrency(Math.abs(diff)) +
                        (diff > 0 ? ' higher than' : ' lower than')}{' '}
                    in {label(previous)}.
                  </>
                )}
              </p>
            </>
          )}
          {failed && <p>Could not load earlier transactions.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Six-month overview</CardTitle>
          <CardDescription>
            Each pair shows planned income above recorded spending. Only saved months appear.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs space-y-3 tabular-nums">
          <div className="flex justify-end gap-5">
            <span>Planned income</span>
            <span className="text-primary">Spent</span>
          </div>
          {rows.map((r) => (
            <div className="grid grid-cols-[auto_1fr_auto] gap-3 items-center" key={r.key}>
              <span>
                {label(r.key)}
                {r.key === today ? '*' : ''}
              </span>
              <div className="space-y-1">
                <div
                  className="h-2 rounded-r bg-muted-foreground/50"
                  style={{ width: (r.income / scale) * 100 + '%' }}
                />
                <div
                  className="h-2 rounded-r bg-primary"
                  style={{ width: ((r.spent ?? 0) / scale) * 100 + '%' }}
                />
              </div>
              <div className="text-right">
                {formatCurrency(r.income)}
                <div className="text-primary">
                  {r.spent === undefined ? '—' : formatCurrency(r.spent)}
                </div>
              </div>
            </div>
          ))}
          {rows.some((r) => r.key === today) && <p>* Month in progress</p>}
          {rows.length < 2 && <p>More comparisons will appear as you add budgets.</p>}
        </CardContent>
      </Card>
    </div>
  )
}

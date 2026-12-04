import { BarChart3, TrendingDown, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { PeriodReceipt } from '../components/PeriodReceipt'
import { addDays, formatMoney, formatQty, isoDate, parseDate, shortDay } from '../format'
import type { Entry } from '../supabase'
import { sumTotals, useEntries } from '../useEntries'

type Period = '7' | '30' | 'month' | '90'
const PERIODS: { id: Period; label: string }[] = [
  { id: '7', label: '7 days' },
  { id: '30', label: '30 days' },
  { id: 'month', label: 'This month' },
  { id: '90', label: '90 days' },
]

function rangeFor(p: Period): { from: string; to: string; days: number } {
  const to = isoDate()
  if (p === 'month') {
    const d = new Date()
    const from = isoDate(new Date(d.getFullYear(), d.getMonth(), 1))
    return { from, to, days: d.getDate() }
  }
  const days = Number(p)
  return { from: addDays(to, -(days - 1)), to, days }
}

interface Group {
  key: string
  total: number
  count: number
  qty: number
  unit: string | null
}

function groupBy(entries: Entry[], key: (e: Entry) => string): Group[] {
  const map = new Map<string, Group>()
  for (const e of entries) {
    const k = key(e)
    const g = map.get(k) ?? { key: k, total: 0, count: 0, qty: 0, unit: e.unit }
    g.total += e.total
    g.count += 1
    g.qty += e.quantity
    map.set(k, g)
  }
  return [...map.values()].sort((a, b) => b.total - a.total)
}

function Rank({ groups, detail, limit = 8 }: { groups: Group[]; detail: (g: Group) => string; limit?: number }) {
  const max = groups[0]?.total || 1
  return (
    <ol className="rank">
      {groups.slice(0, limit).map((g) => (
        <li key={g.key}>
          <span className="rank-label">{g.key}</span>
          <span className="rank-value">{formatMoney(g.total)}</span>
          <span className="rank-detail">{detail(g)}</span>
          <span className="rank-track">
            <span className="rank-fill" style={{ width: `${(g.total / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ol>
  )
}

export function AnalysisScreen() {
  const [period, setPeriod] = useState<Period>('30')
  const { from, to, days } = rangeFor(period)
  const prevFrom = addDays(from, -days)
  // One fetch covers this period and the one before it, for the comparison.
  const { entries } = useEntries(prevFrom, to)
  const [picked, setPicked] = useState<string | null>(null)

  const a = useMemo(() => {
    const all = entries ?? []
    const now = all.filter((e) => e.entry_date >= from)
    const before = all.filter((e) => e.entry_date < from)
    const total = sumTotals(now)
    const prevTotal = sumTotals(before)
    const change = prevTotal > 0 ? ((total - prevTotal) / prevTotal) * 100 : null

    const byDay = new Map<string, number>()
    for (const e of now) byDay.set(e.entry_date, (byDay.get(e.entry_date) ?? 0) + e.total)
    const series: { date: string; total: number }[] = []
    for (let d = from; d <= to; d = addDays(d, 1)) series.push({ date: d, total: byDay.get(d) ?? 0 })
    const activeDays = series.filter((s) => s.total > 0).length
    const busiest = [...series].sort((x, y) => y.total - x.total)[0]

    // Price watch: compare each item's latest unit price with the price before it (from all fetched history).
    const byItem = new Map<string, Entry[]>()
    for (const e of [...all].sort((x, y) => (x.created_at < y.created_at ? 1 : -1))) {
      const k = e.item.trim().toLowerCase()
      byItem.set(k, [...(byItem.get(k) ?? []), e])
    }
    const prices = [...byItem.values()]
      .map((list) => {
        const latest = list[0]!
        const prev = list.find((e) => e.unit_price !== latest.unit_price)
        if (!prev || prev.unit_price === 0) return null
        return { item: latest.item, unit: latest.unit, now: latest.unit_price, was: prev.unit_price, pct: ((latest.unit_price - prev.unit_price) / prev.unit_price) * 100 }
      })
      .filter((x): x is NonNullable<typeof x> => !!x && x.item !== undefined)
      .sort((x, y) => Math.abs(y.pct) - Math.abs(x.pct))

    return {
      now,
      total,
      change,
      series,
      activeDays,
      busiest,
      items: groupBy(now, (e) => e.item.trim()),
      prices,
    }
  }, [entries, from, to])

  const maxDay = Math.max(1, ...a.series.map((s) => s.total))
  const shown = a.series.find((s) => s.date === picked) ?? a.busiest
  const axisStep = Math.ceil(a.series.length / 6)

  return (
    <>
      <h1 className="screen-title">Analysis</h1>
      <div className="chips chips-gap">
        {PERIODS.map((p) => (
          <button key={p.id} type="button" className={`chip ${period === p.id ? 'chip-on' : ''}`} onClick={() => { setPeriod(p.id); setPicked(null) }}>
            {p.label}
          </button>
        ))}
      </div>

      {entries === null ? (
        <div className="skeleton-row" />
      ) : a.now.length === 0 ? (
        <EmptyState icon={BarChart3} title="No purchases in this period" text="Analysis appears once items are entered." />
      ) : (
        <>
          <section className="totals">
            <div className="total-card">
              <span className="total-label">Total spent</span>
              <span className="total-value money-in">{formatMoney(a.total)}</span>
              {a.change !== null && (
                <span className={`trend ${a.change > 0 ? 'ink-red' : 'ink-green'}`}>
                  {a.change > 0 ? <TrendingUp size={16} aria-hidden /> : <TrendingDown size={16} aria-hidden />}
                  {Math.abs(a.change).toFixed(0)}% vs previous {period === 'month' ? `${days} days` : 'period'}
                </span>
              )}
            </div>
            <div className="total-card">
              <span className="total-label">Average per day</span>
              <span className="total-value">{formatMoney(a.total / Math.max(1, a.activeDays))}</span>
              <span className="trend ink-dim">{a.activeDays} days with purchases</span>
            </div>
            <div className="total-card">
              <span className="total-label">Entries</span>
              <span className="total-value">{a.now.length}</span>
            </div>
            <div className="total-card">
              <span className="total-label">Different items</span>
              <span className="total-value">{a.items.length}</span>
            </div>
          </section>

          <div className="card card-gap">
            <h2 className="card-title">Spending per day</h2>
            {shown && (
              <p className="chart-readout">
                <b>{shortDay(shown.date)}</b> · {parseDate(shown.date).toLocaleDateString('en-GB', { weekday: 'long' })} · {formatMoney(shown.total)}
              </p>
            )}
            <div className="columns">
              {a.series.map((s) => (
                <button
                  key={s.date}
                  type="button"
                  className={`column ${shown?.date === s.date ? 'column-on' : ''}`}
                  aria-label={`${shortDay(s.date)}: ${formatMoney(s.total)}`}
                  onClick={() => setPicked(s.date)}
                  onMouseEnter={() => setPicked(s.date)}
                >
                  <span className="column-bar" style={{ height: `${(s.total / maxDay) * 100}%` }} />
                </button>
              ))}
            </div>
            <div className="columns-axis">
              {a.series.map((s, i) => (
                <span key={s.date}>{i % axisStep === 0 ? shortDay(s.date) : ''}</span>
              ))}
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">Top items by money spent</h2>
            <Rank groups={a.items} detail={(g) => `${formatQty(g.qty)} ${g.unit ?? ''} · avg ${formatMoney(g.total / g.qty)} each · ${g.count}×`} />
          </div>

          {a.prices.length > 0 && (
            <div className="card">
              <h2 className="card-title">Price changes</h2>
              <table className="compare price-table">
                <thead>
                  <tr><th>Item</th><th>Was</th><th>Now</th><th>Change</th></tr>
                </thead>
                <tbody>
                  {a.prices.slice(0, 10).map((p) => (
                    <tr key={p.item}>
                      <th>{p.item}</th>
                      <td>{formatMoney(p.was)}</td>
                      <td>{formatMoney(p.now)}</td>
                      <td className={p.pct > 0 ? 'ink-red' : 'ink-green'}>
                        {p.pct > 0 ? '+' : ''}
                        {p.pct.toFixed(0)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

        </>
      )}

      <PeriodReceipt />
    </>
  )
}

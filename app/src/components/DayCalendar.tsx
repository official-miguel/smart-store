import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isoDate, parseDate } from '../format'
import { cachedRange, outbox } from '../offline'
import { useSession } from '../session'
import { supabase } from '../supabase'
import { Sheet } from './Sheet'

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

/** Where a date lives: today is the home screen, other days have their own page. */
export const dayPath = (date: string) => (date >= isoDate() ? '/' : `/days/${date}`)

/** Round calendar button for the day header. Opens a month view where only days with entries can be tapped. */
export function CalendarButton({ date }: { date: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="dv-round" aria-label="Pick a day" onClick={() => setOpen(true)}>
        <CalendarDays size={20} aria-hidden />
      </button>
      {open && <DayCalendar date={date} onClose={() => setOpen(false)} />}
    </>
  )
}

// Days with entries per month, from the server, kept for this visit.
const monthMemo = new Map<string, string[]>()

/** Adds days that have changes still waiting to sync. */
function withWaiting(storeId: string, days: string[]): Set<string> {
  const set = new Set(days)
  for (const op of outbox()) if (op.kind === 'insert' && op.row.store_id === storeId) set.add(op.row.entry_date)
  return set
}

function knownDays(storeId: string, first: string, last: string): Set<string> {
  const days = monthMemo.get(`${storeId}|${first}`) ?? cachedRange(storeId, first, last).map((e) => e.entry_date)
  return withWaiting(storeId, days)
}

function DayCalendar({ date, onClose }: { date: string; onClose: () => void }) {
  const { store } = useSession()
  const navigate = useNavigate()
  const today = isoDate()
  const start = parseDate(date)
  const [month, setMonth] = useState(new Date(start.getFullYear(), start.getMonth(), 1))
  const first = isoDate(month)
  const last = isoDate(new Date(month.getFullYear(), month.getMonth() + 1, 0))
  const isCurrentMonth = month.getFullYear() === new Date().getFullYear() && month.getMonth() === new Date().getMonth()

  // Days known right away (this visit, or saved on the phone); the server's list replaces them.
  const key = `${store?.id}|${first}`
  const [loaded, setLoaded] = useState<{ key: string; days: Set<string> } | null>(null)
  const withEntries = loaded?.key === key ? loaded.days : store ? knownDays(store.id, first, last) : null

  useEffect(() => {
    if (!store) return
    let live = true
    void supabase
      .from('ss_entries')
      .select('entry_date')
      .eq('store_id', store.id)
      .gte('entry_date', first)
      .lte('entry_date', last)
      .limit(5000)
      .then(({ data, error }) => {
        if (error) return // No internet: keep the days known from this phone.
        const days = (data ?? []).map((r) => r.entry_date as string)
        monthMemo.set(`${store.id}|${first}`, days)
        if (live) setLoaded({ key: `${store.id}|${first}`, days: withWaiting(store.id, days) })
      })
    return () => {
      live = false
    }
  }, [store, first, last])

  // Monday-first grid: blanks before the 1st, then each day of the month.
  const cells = useMemo(() => {
    const lead = (month.getDay() + 6) % 7
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    return [
      ...Array.from({ length: lead }, () => null),
      ...Array.from({ length: count }, (_, i) => isoDate(new Date(month.getFullYear(), month.getMonth(), i + 1))),
    ]
  }, [month])

  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))

  return (
    <Sheet title="Pick a day" onClose={onClose}>
      <div className="cal-nav">
        <button type="button" className="dv-round" aria-label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft size={20} aria-hidden />
        </button>
        <span className="cal-month">{month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</span>
        <button type="button" className="dv-round" aria-label="Next month" disabled={isCurrentMonth} onClick={() => shift(1)}>
          <ChevronRight size={20} aria-hidden />
        </button>
      </div>
      <div className="cal-grid" aria-busy={withEntries === null}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="cal-weekday">
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`b${i}`} />
          const has = withEntries?.has(d) ?? false
          const isToday = d === today
          const usable = has || isToday
          return (
            <button
              key={d}
              type="button"
              className={`cal-day ${has ? 'cal-has' : ''} ${isToday ? 'cal-today' : ''} ${d === date ? 'cal-on' : ''}`}
              disabled={!usable}
              aria-label={`${parseDate(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${has ? ', has entries' : ''}`}
              onClick={() => {
                onClose()
                navigate(dayPath(d))
              }}
            >
              {parseDate(d).getDate()}
            </button>
          )
        })}
      </div>
      <p className="cal-key">
        <span className="cal-dot" /> Days with entries
      </p>
    </Sheet>
  )
}

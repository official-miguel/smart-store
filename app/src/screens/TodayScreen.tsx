import { BarChart3, Boxes, ChevronLeft, Plus, ReceiptText } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarButton } from '../components/DayCalendar'
import { DayCard, dayParts } from '../components/DayCard'
import { EntryDetail } from '../components/EntryDetail'
import { QuickAdd } from '../components/QuickAdd'
import { addDays, formatMoney, isoDate } from '../format'
import { downloadReceipt } from '../receipt'
import { useSession } from '../session'
import type { Entry } from '../supabase'
import { sumTotals, useEntries } from '../useEntries'

export function TodayScreen() {
  const { isOwner, store, me } = useSession()
  const today = isoDate()
  const yesterday = addDays(today, -1)
  const { entries, all, reload } = useEntries(yesterday, today)
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<Entry | null>(null)
  const navigate = useNavigate()
  const { weekday, date: pretty } = dayParts(today)

  const todays = (entries ?? []).filter((e) => e.entry_date === today)
  const yest = (entries ?? []).filter((e) => e.entry_date === yesterday)
  const shownToday = (all ?? []).filter((e) => e.entry_date === today)

  return (
    <div className="dv dv-embed">
      <header className="dv-head">
        <button type="button" className="dv-round" aria-label="Previous days" onClick={() => navigate(`/days/${yesterday}`)}>
          <ChevronLeft size={20} aria-hidden />
        </button>
        <span className="dv-title">
          <span className="dv-eyebrow">
            {weekday}, {pretty}
          </span>
          <span className="dv-date dv-date-big">Today</span>
        </span>
        <CalendarButton date={today} />
      </header>

      <section className="dv-hero">
        <span className="dv-hero-label">Bought today</span>
        <span className="dv-hero-amount">{formatMoney(sumTotals(todays))}</span>
        <span className="dv-hero-sub">
          {todays.length} {todays.length === 1 ? 'item' : 'items'}
          {shownToday.length > todays.length && ` · ${shownToday.length - todays.length} crossed out`} · Yesterday{' '}
          {formatMoney(sumTotals(yest))}
        </span>
        {isOwner && (
          <Link to="/analysis" className="dv-hero-link">
            <BarChart3 size={16} aria-hidden /> Analysis
          </Link>
        )}
      </section>

      <h2 className="dv-section">Entered today</h2>
      {entries === null ? (
        <div className="dv-list">
          <div className="dv-card dv-skel" />
          <div className="dv-card dv-skel" />
        </div>
      ) : shownToday.length === 0 ? (
        <div className="dv-empty">
          <Boxes size={32} aria-hidden />
          <p>Nothing entered yet today.</p>
          <span>Tap + each time stock comes into the store.</span>
        </div>
      ) : (
        <div className="dv-list">
          {shownToday.map((e) => (
            <DayCard key={e.id} entry={e} onClick={() => setOpen(e)} />
          ))}
        </div>
      )}

      {isOwner && todays.length > 0 && (
        <button type="button" className="dv-download dv-download-quiet" onClick={() => void downloadReceipt({ storeName: store?.name ?? 'Store', date: today, entries: todays, preparedBy: me?.name })}>
          <ReceiptText size={18} aria-hidden /> Download receipt
        </button>
      )}

      <footer className="dv-foot">@ trillionaire designs</footer>

      <button type="button" className="dv-fab" aria-label="Add item" onClick={() => setAdding(true)}>
        <Plus size={26} strokeWidth={2.5} aria-hidden />
      </button>

      {adding && <QuickAdd date={today} onClose={() => setAdding(false)} onSaved={reload} />}
      {open && <EntryDetail entry={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </div>
  )
}

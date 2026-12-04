import { ChevronLeft, ChevronRight, Inbox, Plus, ReceiptText } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { CalendarButton, dayPath } from '../components/DayCalendar'
import { DayCard, dayParts } from '../components/DayCard'
import { EntryDetail } from '../components/EntryDetail'
import { QuickAdd } from '../components/QuickAdd'
import { addDays, formatMoney, isoDate } from '../format'
import { downloadReceipt } from '../receipt'
import { useSession } from '../session'
import type { Entry } from '../supabase'
import { sumTotals, useEntries } from '../useEntries'

/** A past day: arrows step one day back or forward, the calendar jumps to any day with entries. */
export function DayScreen() {
  const { date = isoDate() } = useParams()
  const navigate = useNavigate()
  const { store, me, isOwner } = useSession()
  const { entries, all, reload } = useEntries(date, date)
  const [open, setOpen] = useState<Entry | null>(null)
  const [adding, setAdding] = useState(false)

  if (date >= isoDate()) return <Navigate to="/" replace />

  const list = entries ?? []
  const shown = all ?? []
  const removed = shown.length - list.length
  const { weekday, date: pretty } = dayParts(date)

  return (
    <div className="dv">
      <header className="dv-head">
        <button type="button" className="dv-round" aria-label="Previous day" onClick={() => navigate(dayPath(addDays(date, -1)))}>
          <ChevronLeft size={20} aria-hidden />
        </button>
        <span className="dv-title dv-title-center">
          <span className="dv-eyebrow">{weekday}</span>
          <span className="dv-date">{pretty}</span>
        </span>
        <button type="button" className="dv-round" aria-label="Next day" onClick={() => navigate(dayPath(addDays(date, 1)))}>
          <ChevronRight size={20} aria-hidden />
        </button>
        <CalendarButton date={date} />
      </header>

      <section className="dv-hero">
        <span className="dv-hero-label">{store?.name} · total bought</span>
        <span className="dv-hero-amount">{formatMoney(sumTotals(list))}</span>
        <span className="dv-hero-sub">
          {list.length} {list.length === 1 ? 'item' : 'items'}
          {removed > 0 && ` · ${removed} crossed out`}
        </span>
      </section>

      {entries === null ? (
        <div className="dv-list">
          <div className="dv-card dv-skel" />
          <div className="dv-card dv-skel" />
        </div>
      ) : shown.length === 0 ? (
        <div className="dv-empty">
          <Inbox size={32} aria-hidden />
          <p>Nothing entered on this day.</p>
          {isOwner && <span>Tap + to add an item.</span>}
        </div>
      ) : (
        <div className="dv-list">
          {shown.map((e) => (
            <DayCard key={e.id} entry={e} onClick={() => setOpen(e)} />
          ))}
        </div>
      )}

      {isOwner && list.length > 0 && (
        <button type="button" className="dv-download dv-download-quiet" onClick={() => void downloadReceipt({ storeName: store?.name ?? 'Store', date, entries: list, preparedBy: me?.name })}>
          <ReceiptText size={18} aria-hidden /> Download receipt
        </button>
      )}

      <footer className="dv-foot">@ trillionaire designs</footer>

      {isOwner && (
        <button type="button" className="dv-fab" aria-label="Add item" onClick={() => setAdding(true)}>
          <Plus size={26} strokeWidth={2.5} aria-hidden />
        </button>
      )}

      {adding && <QuickAdd date={date} onClose={() => setAdding(false)} onSaved={reload} />}
      {open && <EntryDetail entry={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </div>
  )
}

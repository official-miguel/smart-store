import { ChevronLeft, ChevronRight, ReceiptText } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatMoney, isoDate } from '../format'
import { downloadPeriodReceipt } from '../receipt'
import type { ReceiptPeriod } from '../receipt'
import { useSession } from '../session'
import { loadEntries, peekEntries } from '../offline'
import type { Entry } from '../supabase'

const KINDS: { id: ReceiptPeriod; label: string }[] = [
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
  { id: 'year', label: 'Yearly' },
]

/** The week (Mon–Sun), month or year `back` steps before the current one. */
function periodRange(kind: ReceiptPeriod, back: number): { from: string; to: string; label: string } {
  const now = new Date()
  if (kind === 'week') {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) - back * 7)
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
    const short = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    return { from: isoDate(monday), to: isoDate(sunday), label: `${short(monday)} – ${short(sunday)} ${sunday.getFullYear()}` }
  }
  if (kind === 'month') {
    const first = new Date(now.getFullYear(), now.getMonth() - back, 1)
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
    return { from: isoDate(first), to: isoDate(last), label: first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) }
  }
  const year = now.getFullYear() - back
  return { from: `${year}-01-01`, to: `${year}-12-31`, label: String(year) }
}

/** Owner tool at the bottom of Analysis: pick a week, month or year and download its receipt. */
export function PeriodReceipt() {
  const { store, me } = useSession()
  const [kind, setKind] = useState<ReceiptPeriod>('week')
  const [back, setBack] = useState(0)
  const [busy, setBusy] = useState(false)
  const [offline, setOffline] = useState(false)
  const { from, to, label } = periodRange(kind, back)
  const today = isoDate()
  const end = to < today ? to : today

  // Show the last known numbers for this period at once; the server's answer replaces them.
  const key = `${store?.id}|${from}|${end}`
  const [loaded, setLoaded] = useState<{ key: string; entries: Entry[] | null }>({ key: '', entries: null })
  const entries = loaded.key === key ? loaded.entries : store ? peekEntries(store.id, from, end, { activeOnly: true }) : null

  useEffect(() => {
    if (!store) return
    let live = true
    // From the server, or this phone's copy when offline (then only recent days are available).
    loadEntries(store.id, from, end, { activeOnly: true })
      .then((res) => {
        if (!live) return
        setLoaded({ key: `${store.id}|${from}|${end}`, entries: res.entries })
        setOffline(res.offline)
      })
      .catch(() => live && setLoaded({ key: `${store.id}|${from}|${end}`, entries: [] }))
    return () => {
      live = false
    }
  }, [store, from, end])

  const total = (entries ?? []).reduce((s, e) => s + e.total, 0)
  const count = entries?.length ?? 0

  const download = async () => {
    if (!store || !entries) return
    setBusy(true)
    await downloadPeriodReceipt({ storeName: store.name, period: kind, from, to, label, entries, preparedBy: me?.name })
    setBusy(false)
  }

  return (
    <div className="card receipt-card">
      <h2 className="card-title">Download receipts</h2>
      <div className="segmented segmented-3" role="group" aria-label="Receipt period">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            className={`segment ${kind === k.id ? 'segment-on' : ''}`}
            aria-pressed={kind === k.id}
            onClick={() => {
              setKind(k.id)
              setBack(0)
            }}
          >
            {k.label}
          </button>
        ))}
      </div>

      <div className="receipt-nav">
        <button type="button" className="dv-round" aria-label="Earlier period" onClick={() => setBack(back + 1)}>
          <ChevronLeft size={20} aria-hidden />
        </button>
        <span className="receipt-period">
          <b>{label}</b>
          <small>{back === 0 ? `This ${kind}` : back === 1 ? `Last ${kind}` : `${back} ${kind}s ago`}</small>
        </span>
        <button type="button" className="dv-round" aria-label="Later period" disabled={back === 0} onClick={() => setBack(back - 1)}>
          <ChevronRight size={20} aria-hidden />
        </button>
      </div>

      <div className="receipt-sum">
        <span>{entries === null ? 'Loading…' : `${count} ${count === 1 ? 'item' : 'items'}`}</span>
        <b>{formatMoney(total)}</b>
      </div>

      <button type="button" className="btn btn-primary" disabled={!entries || busy} onClick={() => void download()}>
        <ReceiptText size={20} aria-hidden /> {busy ? 'Preparing…' : 'Download receipt'}
      </button>
      <p className="receipt-note">
        {offline ? 'Offline: using entries saved on this phone. ' : ''}Deleted entries and old versions of edited entries are left out.
      </p>
    </div>
  )
}

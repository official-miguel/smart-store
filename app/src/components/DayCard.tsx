import { CloudOff, Pencil } from 'lucide-react'
import { formatMoney, formatQty, parseDate, timeOf } from '../format'
import type { Entry } from '../supabase'

/** { weekday: "Friday", date: "4 Dec 2026" } */
export function dayParts(iso: string) {
  const d = parseDate(iso)
  return {
    weekday: d.toLocaleDateString('en-GB', { weekday: 'long' }),
    date: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
  }
}

/** One item: letter badge, name, quantity × price, total, and a quiet "Edited by" note when it was changed. */
export function DayCard({ entry: e, onClick }: { entry: Entry; onClick: () => void }) {
  const voided = !!e.voided_at
  return (
    <button
      type="button"
      className={`dv-card ${voided ? 'dv-card-void' : ''}`}
      aria-label={voided ? `${e.item}, ${e.void_reason === 'edited' ? 'replaced by an edit' : 'deleted'}, not counted` : undefined}
      onClick={onClick}
    >
      <span className="dv-row">
        <span className="dv-badge" aria-hidden>
          {e.item.trim().charAt(0).toUpperCase()}
        </span>
        <span className="dv-main">
          <span className="dv-item">{e.item}</span>
          <span className="dv-sub">
            {formatQty(e.quantity)} {e.unit ?? ''} × {formatMoney(e.unit_price)}
            {e.created_by_name ? ` · ${e.created_by_name}` : ''}
          </span>
        </span>
        <span className="dv-end">
          <span className="dv-total">{formatMoney(e.total)}</span>
          {voided && <span className="dv-void-tag">{e.void_reason === 'edited' ? 'Edited' : 'Deleted'}</span>}
          {e.pending && (
            <span className="dv-pending-tag" title="Saved on this phone, waiting for internet">
              <CloudOff size={11} aria-hidden /> Not synced
            </span>
          )}
        </span>
      </span>
      {!voided && e.edited_at && (
        <span className="dv-edited">
          <Pencil size={12} aria-hidden /> Edited by {e.edited_by_name ?? 'the owner'} · {timeOf(e.edited_at)}
        </span>
      )}
    </button>
  )
}

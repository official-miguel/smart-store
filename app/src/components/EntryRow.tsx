import { Package } from 'lucide-react'
import { formatMoney, formatQty, timeOf } from '../format'
import type { Entry } from '../supabase'

export function EntryRow({ entry, onOpen, showWho }: { entry: Entry; onOpen: () => void; showWho?: boolean }) {
  const qty = `${formatQty(entry.quantity)} ${entry.unit ?? ''}`.trim()
  return (
    <button type="button" className="list-row" onClick={onOpen}>
      <span className="row-icon">
        <Package size={22} aria-hidden />
      </span>
      <span className="list-main">
        <span className="list-title">{entry.item}</span>
        <span className="list-sub">
          {qty} × {formatMoney(entry.unit_price)}
          {showWho && entry.created_by_name ? ` · ${entry.created_by_name}` : ''} · {timeOf(entry.created_at)}
        </span>
      </span>
      <span className="row-end">
        <span className="row-amount">{formatMoney(entry.total)}</span>
        {entry.category && <span className="tag">{entry.category}</span>}
      </span>
    </button>
  )
}

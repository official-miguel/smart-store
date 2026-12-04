import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { dayLabel, formatMoney, formatQty, timeOf } from '../format'
import { useSession } from '../session'
import { voidEntry } from '../offline'
import { errorText } from '../supabase'
import type { Entry } from '../supabase'
import { useToast } from '../toast'
import { EntryForm } from './EntryForm'
import { Sheet } from './Sheet'

export function EntryDetail({ entry, onClose, onChanged }: { entry: Entry; onClose: () => void; onChanged: () => void }) {
  const { isOwner, me } = useSession()
  const toast = useToast()
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (editing) return <EntryForm entry={entry} onClose={onClose} onSaved={onChanged} />

  const remove = async () => {
    let queued = false
    try {
      ;({ queued } = await voidEntry(entry.store_id, entry.id, me?.name ?? null))
    } catch (err) {
      return setError(errorText(err))
    }
    toast(queued ? 'Crossed out on this phone. It will sync when you’re online.' : 'Entry crossed out')
    onChanged()
    onClose()
  }

  return (
    <Sheet title={entry.item} onClose={onClose}>
      <p className={`detail-amount ${entry.voided_at ? 'struck' : ''}`}>{formatMoney(entry.total)}</p>
      <table className="compare detail-table">
        <tbody>
          <tr><th>Quantity</th><td>{formatQty(entry.quantity)} {entry.unit}</td></tr>
          <tr><th>Price per unit</th><td>{formatMoney(entry.unit_price)}</td></tr>
          {entry.category && <tr><th>Category</th><td>{entry.category}</td></tr>}
          {entry.supplier && <tr><th>Supplier</th><td>{entry.supplier}</td></tr>}
          <tr><th>Day</th><td>{dayLabel(entry.entry_date)}</td></tr>
          <tr><th>Entered by</th><td>{entry.created_by_name ?? '—'} at {timeOf(entry.created_at)}</td></tr>
          {entry.edited_at && <tr><th>Edited by</th><td>{entry.edited_by_name ?? '—'} at {timeOf(entry.edited_at)}</td></tr>}
        </tbody>
      </table>
      {entry.note && <p className="detail-note">{entry.note}</p>}
      {error && <p className="field-error">{error}</p>}
      {entry.voided_at && (
        <p className="void-note">
          {entry.void_reason === 'edited' ? 'Replaced by an edit' : 'Deleted'}
          {entry.voided_by_name ? ` by ${entry.voided_by_name}` : ''} at {timeOf(entry.voided_at)}. Not counted in totals.
        </p>
      )}
      {isOwner && !entry.voided_at &&
        (confirm ? (
          <>
            <p className="sheet-text">Delete this entry? It stays on the list crossed out and is no longer counted. This cannot be undone.</p>
            <div className="btn-pair">
              <button type="button" className="btn btn-quiet" onClick={() => setConfirm(false)}>Keep it</button>
              <button type="button" className="btn btn-danger" onClick={() => void remove()}>Delete</button>
            </div>
          </>
        ) : (
          <div className="btn-pair">
            <button type="button" className="btn btn-quiet" onClick={() => setEditing(true)}>
              <Pencil size={18} aria-hidden /> Edit
            </button>
            <button type="button" className="btn btn-quiet ink-red" onClick={() => setConfirm(true)}>
              <Trash2 size={18} aria-hidden /> Delete
            </button>
          </div>
        ))}
    </Sheet>
  )
}

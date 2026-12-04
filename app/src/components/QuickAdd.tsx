import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { formatMoney } from '../format'
import { cachedRange, saveEntry } from '../offline'
import { useSession } from '../session'
import { errorText, supabase } from '../supabase'
import { useToast } from '../toast'

interface Known {
  item: string
  unit: string | null
  unit_price: number
  category: string | null
  supplier: string | null
}

/**
 * The dark pull-up panel from the design: three white fields and a green button.
 * Typing an item you've bought before fills in its usual price.
 */
export function QuickAdd({ date, onClose, onSaved }: { date: string; onClose: () => void; onSaved: () => void }) {
  const { store, me } = useSession()
  const toast = useToast()
  const [known, setKnown] = useState<Known[]>([])
  const [item, setItem] = useState('')
  const [qty, setQty] = useState('')
  const [price, setPrice] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!store) return
    void supabase
      .from('ss_entries')
      .select('item, unit, unit_price, category, supplier')
      .is('voided_at', null)
      .eq('store_id', store.id)
      .order('created_at', { ascending: false })
      .limit(1000)
      .then(({ data }) => {
        const seen = new Map<string, Known>()
        // No internet: suggest from this phone's copy of earlier entries.
        for (const r of data ?? cachedRange(store.id, null, null).filter((e) => !e.voided_at)) {
          const key = String(r.item).toLowerCase()
          if (!seen.has(key)) seen.set(key, { ...r, unit_price: Number(r.unit_price) } as Known)
        }
        setKnown([...seen.values()])
      })
  }, [store])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const match = known.find((k) => k.item.toLowerCase() === item.trim().toLowerCase())
  const pickItem = (name: string) => {
    setItem(name)
    const k = known.find((x) => x.item.toLowerCase() === name.trim().toLowerCase())
    if (k && !price) setPrice(String(k.unit_price))
  }

  const q = Number(qty)
  const p = Number(price)
  const total = q > 0 && p >= 0 ? q * p : 0

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!store) return
    if (!item.trim()) return setError('Type the item name.')
    if (!(q > 0)) return setError('Quantity must be more than 0.')
    if (price === '' || !(p >= 0)) return setError('Type the price for one unit.')
    setBusy(true)
    setError(null)
    let queued = false
    try {
      ;({ queued } = await saveEntry(
        {
          store_id: store.id,
          entry_date: date,
          item: item.trim(),
          quantity: q,
          unit_price: p,
          unit: match?.unit ?? 'pcs',
          category: match?.category ?? null,
          supplier: match?.supplier ?? null,
          note: null,
        },
        me?.name ?? null,
      ))
    } catch (err) {
      setBusy(false)
      return setError(errorText(err))
    }
    setBusy(false)
    toast(queued ? `${item.trim()} saved on this phone. It will sync when you're online.` : `${item.trim()} added`)
    onSaved()
    onClose()
  }

  return (
    <div className="qa-backdrop" onClick={onClose}>
      <form
        className="qa-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qa-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <button type="button" className="qa-handle" aria-label="Close" onClick={onClose} />
        <div className="qa-head">
          <h2 id="qa-title">Add item</h2>
          <button type="button" className="dv-round" aria-label="Close" onClick={onClose}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <label className="qa-field">
          <span>Item</span>
          <input
            list="qa-known"
            value={item}
            onChange={(e) => pickItem(e.target.value)}
            placeholder="e.g. Sugar 2kg"
            autoFocus
            autoComplete="off"
          />
        </label>
        <datalist id="qa-known">
          {known.map((k) => (
            <option key={k.item} value={k.item} />
          ))}
        </datalist>
        <div className="qa-pair">
          <label className="qa-field">
            <span>Quantity{match?.unit ? ` (${match.unit})` : ''}</span>
            <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" />
          </label>
          <label className="qa-field">
            <span>Price each (KSh)</span>
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" />
          </label>
        </div>
        {error && <p className="qa-error">{error}</p>}
        <button type="submit" className="qa-save" disabled={busy}>
          <span>{busy ? 'Saving…' : 'Add item'}</span>
          {total > 0 && <b>{formatMoney(total)}</b>}
        </button>
      </form>
    </div>
  )
}

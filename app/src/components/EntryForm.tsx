import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { formatMoney, isoDate } from '../format'
import { saveEntry } from '../offline'
import { useSession } from '../session'
import { errorText, supabase } from '../supabase'
import type { Entry } from '../supabase'
import { useToast } from '../toast'
import { Sheet } from './Sheet'

const UNITS = ['pcs', 'kg', 'litres', 'bags', 'boxes', 'crates', 'packets']

interface Known {
  item: string
  unit: string | null
  unit_price: number
  category: string | null
  supplier: string | null
}

/** Remembers past items so typing a name fills in the usual unit, price and category. */
function useKnownItems(storeId: string | undefined) {
  const [known, setKnown] = useState<Known[]>([])
  useEffect(() => {
    if (!storeId) return
    void supabase
      .from('ss_entries')
      .select('item, unit, unit_price, category, supplier')
      .is('voided_at', null)
      .eq('store_id', storeId)
      .order('created_at', { ascending: false })
      .limit(1000)
      .then(({ data }) => {
        const seen = new Map<string, Known>()
        for (const r of data ?? []) {
          const key = String(r.item).toLowerCase()
          if (!seen.has(key)) seen.set(key, { ...r, unit_price: Number(r.unit_price) } as Known)
        }
        setKnown([...seen.values()])
      })
  }, [storeId])
  return known
}

export function EntryForm({ entry, onClose, onSaved }: { entry?: Entry; onClose: () => void; onSaved?: () => void }) {
  const { store, me, isOwner } = useSession()
  const toast = useToast()
  const known = useKnownItems(store?.id)
  const [item, setItem] = useState(entry?.item ?? '')
  const [qty, setQty] = useState(entry ? String(entry.quantity) : '')
  const [unit, setUnit] = useState(entry?.unit ?? 'pcs')
  const [price, setPrice] = useState(entry ? String(entry.unit_price) : '')
  const [category, setCategory] = useState(entry?.category ?? '')
  const [supplier, setSupplier] = useState(entry?.supplier ?? '')
  const [note, setNote] = useState(entry?.note ?? '')
  const [date, setDate] = useState(entry?.entry_date ?? isoDate())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const categories = useMemo(() => [...new Set(known.map((k) => k.category).filter(Boolean))] as string[], [known])
  const suppliers = useMemo(() => [...new Set(known.map((k) => k.supplier).filter(Boolean))] as string[], [known])

  const q = Number(qty)
  const p = Number(price)
  const total = q > 0 && p >= 0 ? q * p : 0

  const pickItem = (name: string) => {
    setItem(name)
    if (entry) return
    const k = known.find((x) => x.item.toLowerCase() === name.trim().toLowerCase())
    if (k) {
      if (k.unit) setUnit(k.unit)
      if (!price) setPrice(String(k.unit_price))
      if (!category && k.category) setCategory(k.category)
      if (!supplier && k.supplier) setSupplier(k.supplier)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!store) return
    if (!item.trim()) return setError('Type the item name.')
    if (!(q > 0)) return setError('Quantity must be more than 0.')
    if (!(p >= 0) || price === '') return setError('Type the price for one unit.')
    setBusy(true)
    setError(null)
    const row = {
      item: item.trim(),
      quantity: q,
      unit: unit.trim() || null,
      unit_price: p,
      category: category.trim() || null,
      supplier: supplier.trim() || null,
      note: note.trim() || null,
      entry_date: date,
    }
    let queued = false
    try {
      ;({ queued } = await saveEntry(
        entry ? { ...row, store_id: entry.store_id, replaces: entry.id } : { ...row, store_id: store.id },
        me?.name ?? null,
      ))
    } catch (err) {
      setBusy(false)
      return setError(errorText(err))
    }
    setBusy(false)
    if (queued) toast('Saved on this phone. It will sync when you’re online.')
    else toast(entry ? 'Changes saved' : `${row.item} added`)
    onSaved?.()
    onClose()
  }

  return (
    <Sheet title={entry ? 'Edit item' : 'Add item'} onClose={onClose}>
      <form onSubmit={submit}>
        <label className="field">
          <span>Item name</span>
          <input
            list="known-items"
            value={item}
            onChange={(e) => pickItem(e.target.value)}
            placeholder="e.g. Sugar 2kg"
            autoFocus={!entry}
            autoComplete="off"
          />
          <datalist id="known-items">
            {known.map((k) => (
              <option key={k.item} value={k.item} />
            ))}
          </datalist>
        </label>

        <div className="price-pair">
          <label className="field">
            <span>Quantity</span>
            <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="0" />
          </label>
          <label className="field">
            <span>Price per unit (KSh)</span>
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" />
          </label>
        </div>

        <div className="field">
          <span>Unit</span>
          <div className="chips">
            {UNITS.map((u) => (
              <button key={u} type="button" className={`chip ${unit === u ? 'chip-on' : ''}`} onClick={() => setUnit(u)}>
                {u}
              </button>
            ))}
          </div>
        </div>

        <div className="total-strip">
          <span>Total</span>
          <b>{formatMoney(total)}</b>
        </div>

        <label className="field">
          <span>Category (optional)</span>
          <input list="known-cats" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Groceries" />
          <datalist id="known-cats">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>

        <label className="field">
          <span>Supplier (optional)</span>
          <input list="known-sups" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Where you bought it" />
          <datalist id="known-sups">
            {suppliers.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>

        <label className="field">
          <span>Note (optional)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        {isOwner && (
          <label className="field">
            <span>Day</span>
            <input type="date" value={date} max={isoDate()} onChange={(e) => setDate(e.target.value)} />
          </label>
        )}

        {error && <p className="field-error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : entry ? 'Save changes' : 'Add to store'}
        </button>
      </form>
    </Sheet>
  )
}

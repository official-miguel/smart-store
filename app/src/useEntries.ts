import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSession } from './session'
import { loadEntries, peekEntries, useOutboxVersion } from './offline'
import { errorText, supabase } from './supabase'
import type { Entry } from './supabase'

/** Entries for the current store between two dates (inclusive). Re-fetches when anything changes in the store. */
export function useEntries(from: string | null, to: string | null) {
  const { store } = useSession()
  const storeId = store?.id
  const key = `${storeId}|${from}|${to}`

  // Start from what is already known (this visit or saved on the phone) so the page shows at once,
  // then swap in the server's answer when it arrives.
  const peek = () => {
    const list = storeId ? peekEntries(storeId, from, to) : null
    return list ? sortVersions(list) : null
  }
  const [state, setState] = useState<{ key: string; all: Entry[] | null }>(() => ({ key, all: peek() }))
  const all = state.key === key ? state.all : peek()
  const [error, setError] = useState<string | null>(null)

  const [offline, setOffline] = useState(false)
  const outboxVersion = useOutboxVersion()

  const load = useCallback(async () => {
    if (!storeId) return
    try {
      const res = await loadEntries(storeId, from, to)
      setError(null)
      setOffline(res.offline)
      setState({ key: `${storeId}|${from}|${to}`, all: sortVersions(res.entries) })
    } catch (err) {
      setError(errorText(err))
    }
  }, [storeId, from, to])

  // Reload when waiting changes are added or sent, and after a sync.
  useEffect(() => {
    void load()
  }, [load, outboxVersion])
  useEffect(() => {
    const l = () => void load()
    window.addEventListener('ss-synced', l)
    window.addEventListener('online', l)
    return () => {
      window.removeEventListener('ss-synced', l)
      window.removeEventListener('online', l)
    }
  }, [load])

  // Live updates: when a worker adds an item, the owner's screen updates too.
  useEffect(() => {
    if (!storeId) return
    const ch = supabase
      .channel(`entries-${storeId}-${from}-${to}-${Math.random()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ss_entries', filter: `store_id=eq.${storeId}` }, () => void load())
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [storeId, from, to, load])

  // `entries` is what counts: crossed-out (deleted or replaced) rows are left out.
  // `all` includes them, for lists that show them crossed out.
  const entries = useMemo(() => (all ? all.filter(isActive) : null), [all])
  return { entries, all, error, offline, reload: load }
}

export const isActive = (e: Entry) => !e.voided_at

/** Newest first; an edited entry's old versions sit right under the new one. */
function sortVersions(list: Entry[]): Entry[] {
  return [...list].sort((a, b) => {
    if (a.entry_date !== b.entry_date) return a.entry_date < b.entry_date ? 1 : -1
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1
    if (!a.voided_at !== !b.voided_at) return a.voided_at ? 1 : -1
    return (b.voided_at ?? '').localeCompare(a.voided_at ?? '')
  })
}

export function sumTotals(entries: Entry[]): number {
  return entries.reduce((s, e) => s + (e.voided_at ? 0 : e.total), 0)
}

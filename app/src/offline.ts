/**
 * Offline support for entries.
 *
 * - Every successful load is copied to this phone (localStorage), so screens still show the
 *   last-known entries with no internet.
 * - Adds, edits and deletes made with no internet go into an outbox on this phone and are sent,
 *   in order, as soon as the internet is back. Each new entry gets its id here, so a change that
 *   is sent twice (e.g. the connection dropped mid-way) is only saved once.
 */
import { useEffect, useState } from 'react'
import { errorText, supabase, toEntry } from './supabase'
import type { Entry } from './supabase'

const CACHE_PREFIX = 'ss.entries.'
const OUTBOX_KEY = 'ss.outbox'
const MAX_CACHED = 3000

/** Fields the app sends when saving an entry. `replaces` makes it a new version of an existing entry. */
export interface EntryRow {
  id: string
  store_id: string
  entry_date: string
  item: string
  quantity: number
  unit_price: number
  unit: string | null
  category: string | null
  supplier: string | null
  note: string | null
  replaces?: string | null
  /** When it was entered on this phone (the server keeps it if it is recent). */
  created_at: string
}

type Op =
  | { kind: 'insert'; opId: string; row: EntryRow; byName: string | null; at: string }
  | { kind: 'void'; opId: string; storeId: string; entryId: string; byName: string | null; at: string }

// ---------- small storage helpers ----------

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or private mode: the app still works online */
  }
}

/** True when a failed request means "no connection" rather than "the server said no". */
export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  const msg = errorText(err)
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|timed? ?out|no internet|aborterror|ERR_INTERNET|ERR_NETWORK/i.test(msg)
}

// ---------- cached entries ----------

/** Adds freshly loaded entries to this phone's copy for the store. */
function remember(storeId: string, rows: Entry[]) {
  const map = new Map<string, Entry>(read<Entry[]>(CACHE_PREFIX + storeId, []).map((e) => [e.id, e]))
  for (const e of rows) map.set(e.id, e)
  const kept = [...map.values()].sort((a, b) => (a.entry_date === b.entry_date ? b.created_at.localeCompare(a.created_at) : b.entry_date.localeCompare(a.entry_date)))
  write(CACHE_PREFIX + storeId, kept.slice(0, MAX_CACHED))
}

/** A loaded range is complete: drop cached rows in that range that the server no longer has. */
function replaceRange(storeId: string, from: string | null, to: string | null, rows: Entry[]) {
  const inRange = (e: Entry) => (!from || e.entry_date >= from) && (!to || e.entry_date <= to)
  const others = read<Entry[]>(CACHE_PREFIX + storeId, []).filter((e) => !inRange(e))
  write(CACHE_PREFIX + storeId, others)
  remember(storeId, rows)
}

export function cachedRange(storeId: string, from: string | null, to: string | null): Entry[] {
  return read<Entry[]>(CACHE_PREFIX + storeId, []).filter((e) => (!from || e.entry_date >= from) && (!to || e.entry_date <= to))
}

// Last server answer for each range opened in this visit, so going back to a page is instant.
const memo = new Map<string, Entry[]>()
const memoKey = (storeId: string, from: string | null, to: string | null, activeOnly?: boolean) =>
  `${storeId}|${from ?? ''}|${to ?? ''}|${activeOnly ? 'a' : ''}`

/**
 * What a page can show right away, before asking the server: the last answer for this range in
 * this visit, otherwise the copy saved on this phone. Null only when nothing is known yet.
 */
export function peekEntries(
  storeId: string,
  from: string | null,
  to: string | null,
  opts: { activeOnly?: boolean } = {},
): Entry[] | null {
  let base = memo.get(memoKey(storeId, from, to, opts.activeOnly)) ?? null
  if (!base) {
    try {
      if (localStorage.getItem(CACHE_PREFIX + storeId) === null) return null
    } catch {
      return null
    }
    base = cachedRange(storeId, from, to)
  }
  let list = applyOutbox(base, storeId, from, to)
  if (opts.activeOnly) list = list.filter((e) => !e.voided_at)
  return list
}

/**
 * Entries for a store between two dates, from the server when online, otherwise from this phone.
 * Changes still waiting in the outbox are applied on top, so the screen matches what you did.
 */
export async function loadEntries(
  storeId: string,
  from: string | null,
  to: string | null,
  opts: { activeOnly?: boolean } = {},
): Promise<{ entries: Entry[]; offline: boolean }> {
  let q = supabase.from('ss_entries').select('*').eq('store_id', storeId)
  if (from) q = q.gte('entry_date', from)
  if (to) q = q.lte('entry_date', to)
  if (opts.activeOnly) q = q.is('voided_at', null)
  let base: Entry[]
  let offline = false
  try {
    const { data, error } = await q.order('entry_date', { ascending: false }).order('created_at', { ascending: false }).limit(20000)
    if (error) throw error
    base = (data ?? []).map(toEntry)
    memo.set(memoKey(storeId, from, to, opts.activeOnly), base)
    if (opts.activeOnly) remember(storeId, base)
    else replaceRange(storeId, from, to, base)
  } catch (err) {
    if (!isNetworkError(err)) throw err
    offline = true
    base = cachedRange(storeId, from, to)
  }
  let list = applyOutbox(base, storeId, from, to)
  if (opts.activeOnly) list = list.filter((e) => !e.voided_at)
  return { entries: list, offline }
}

// ---------- outbox ----------

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export function outbox(): Op[] {
  return read<Op[]>(OUTBOX_KEY, [])
}

function setOutbox(ops: Op[]) {
  write(OUTBOX_KEY, ops)
  notify()
}

function pendingEntry(op: Extract<Op, { kind: 'insert' }>): Entry {
  const r = op.row
  return {
    ...r,
    replaces: r.replaces ?? null,
    total: Math.round(r.quantity * r.unit_price * 100) / 100,
    created_by: '',
    created_by_name: op.byName,
    edited_at: r.replaces ? op.at : null,
    edited_by: null,
    edited_by_name: r.replaces ? op.byName : null,
    voided_at: null,
    voided_by_name: null,
    void_reason: null,
    replaced_by: null,
    pending: true,
  }
}

/** Shows waiting changes on top of loaded entries. */
function applyOutbox(base: Entry[], storeId: string, from: string | null, to: string | null): Entry[] {
  const byId = new Map(base.map((e) => [e.id, { ...e }]))
  for (const op of outbox()) {
    if (op.kind === 'insert') {
      if (op.row.store_id !== storeId) continue
      const e = pendingEntry(op)
      if (op.row.replaces) {
        const old = byId.get(op.row.replaces)
        if (old) {
          old.voided_at = op.at
          old.void_reason = 'edited'
          old.voided_by_name = op.byName
          old.replaced_by = e.id
          old.pending = true
          // An edit keeps the original "entered by" and time.
          e.created_at = old.created_at
          e.created_by_name = old.created_by_name
        }
      }
      if (!byId.has(e.id) && (!from || e.entry_date >= from) && (!to || e.entry_date <= to)) byId.set(e.id, e)
    } else if (op.storeId === storeId) {
      const e = byId.get(op.entryId)
      if (e && !e.voided_at) {
        e.voided_at = op.at
        e.void_reason = 'deleted'
        e.voided_by_name = op.byName
        e.pending = true
      }
    }
  }
  return [...byId.values()]
}

async function send(op: Op): Promise<void> {
  if (op.kind === 'insert') {
    const { error } = await supabase.from('ss_entries').insert(op.row)
    // 23505 = this id is already saved: an earlier try got through, so it's done.
    if (error && error.code !== '23505') throw error
  } else {
    const { error } = await supabase
      .from('ss_entries')
      .update({ voided_at: op.at, void_reason: 'deleted' })
      .eq('id', op.entryId)
    if (error && !/already changed or removed/i.test(error.message)) throw error
  }
}

let flushing: Promise<void> | null = null
const syncState = { syncing: false, lastError: null as string | null }

/** Sends waiting changes in order. Stops at the first connection problem and tries again later. */
export function flush(): Promise<void> {
  if (flushing) return flushing
  flushing = (async () => {
    let sent = 0
    syncState.syncing = true
    notify()
    try {
      while (outbox().length) {
        if (!navigator.onLine) break
        const op = outbox()[0]!
        try {
          await send(op)
        } catch (err) {
          if (isNetworkError(err)) break
          // The server refused it (e.g. no longer allowed): drop it so the rest can go through.
          syncState.lastError = `Couldn't sync “${op.kind === 'insert' ? op.row.item : 'a delete'}”: ${errorText(err)}`
          window.dispatchEvent(new CustomEvent('ss-sync-error', { detail: syncState.lastError }))
        }
        setOutbox(outbox().filter((o) => o.opId !== op.opId))
        sent += 1
      }
    } finally {
      syncState.syncing = false
      flushing = null
      notify()
      if (sent) window.dispatchEvent(new Event('ss-synced'))
      if (sent && outbox().length === 0) window.dispatchEvent(new Event('ss-synced-all'))
    }
  })()
  return flushing
}

/**
 * Saves a change: straight to the server when online (so mistakes show in the form),
 * otherwise into the outbox. Returns `queued: true` when it will be sent later.
 */
async function save(op: Op): Promise<{ queued: boolean }> {
  // Keep order: if older changes are still waiting, this one waits behind them.
  if (navigator.onLine && outbox().length === 0) {
    try {
      await send(op)
      window.dispatchEvent(new Event('ss-synced'))
      return { queued: false }
    } catch (err) {
      if (!isNetworkError(err)) throw err
    }
  }
  setOutbox([...outbox(), op])
  void flush()
  return { queued: true }
}

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
      })

/** Add an entry, or a new version of one (`replaces`). */
export function saveEntry(
  fields: Omit<EntryRow, 'id' | 'created_at'>,
  byName: string | null,
): Promise<{ queued: boolean }> {
  const at = new Date().toISOString()
  return save({ kind: 'insert', opId: newId(), row: { ...fields, id: newId(), created_at: at }, byName, at })
}

/** Cross an entry out. */
export function voidEntry(storeId: string, entryId: string, byName: string | null): Promise<{ queued: boolean }> {
  return save({ kind: 'void', opId: newId(), storeId, entryId, byName, at: new Date().toISOString() })
}

// ---------- status for the UI ----------

export function useSyncStatus() {
  const [, bump] = useState(0)
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const l = () => bump((n) => n + 1)
    listeners.add(l)
    const up = () => {
      setOnline(true)
      void flush()
    }
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    // Other tabs on this phone change the outbox too.
    const storage = (e: StorageEvent) => e.key === OUTBOX_KEY && l()
    window.addEventListener('storage', storage)
    return () => {
      listeners.delete(l)
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
      window.removeEventListener('storage', storage)
    }
  }, [])
  return { online, waiting: outbox().length, syncing: syncState.syncing }
}

/** Re-render when the outbox changes (so pending entries appear/disappear). */
export function useOutboxVersion(): number {
  const [n, setN] = useState(0)
  useEffect(() => {
    const l = () => setN((x) => x + 1)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return n
}

/** Try to send waiting changes now, when the app starts, and every 20 s while any are waiting. */
export function startSync() {
  void flush()
  window.setInterval(() => {
    if (outbox().length && navigator.onLine) void flush()
  }, 20000)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void flush()
  })
}

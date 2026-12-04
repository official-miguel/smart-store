import { createClient } from '@supabase/supabase-js'

const TIMEOUT_MS = 12000

/**
 * Fetch for Supabase that gives up fast: at once when the phone has no internet, and after 12 s on a
 * weak connection. It fails as an "abort", which Supabase does not retry, so screens fall back to the
 * copy saved on this phone straight away instead of waiting through several retries.
 */
const quickFetch: typeof fetch = (input, init) => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return Promise.reject(new DOMException('No internet connection', 'AbortError'))
  }
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(new DOMException('Connection timed out', 'AbortError')), TIMEOUT_MS)
  const outer = init?.signal
  if (outer) {
    if (outer.aborted) ctrl.abort(outer.reason)
    else outer.addEventListener('abort', () => ctrl.abort(outer.reason), { once: true })
  }
  return fetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(timer))
}

const URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const KEY = (import.meta.env.VITE_SUPABASE_KEY as string | undefined)?.trim()

/** Where Supabase keeps this project's sign-in on the phone (its default name). */
export const AUTH_STORAGE_KEY = (() => {
  try {
    return `sb-${new globalThis.URL(URL ?? '').hostname.split('.')[0]}-auth-token`
  } catch {
    return 'sb-not-configured-auth-token'
  }
})()

/** True when the app was built without its Supabase settings (e.g. not added on the hosting site). */
export const configMissing = !URL || !KEY

// With settings missing, a placeholder keeps the app from crashing so it can explain what to fix.
export const supabase = createClient(URL || 'https://not-configured.invalid', KEY || 'missing', {
  global: { fetch: quickFetch },
})

/**
 * Opened from a "set a new password" email link? Checked before Supabase reads (and clears) the link,
 * and kept up to date by the auth event, so the app can ask for the new password.
 */
export const recovery = {
  pending: typeof window !== 'undefined' && /type=recovery/.test(window.location.hash),
}
supabase.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') {
    recovery.pending = true
    window.dispatchEvent(new Event('ss-password-recovery'))
  }
})

export type Role = 'owner' | 'admin' | 'worker'

export const roleLabel = (r: Role | null | undefined) => (r === 'owner' ? 'Owner' : r === 'admin' ? 'Admin' : 'Worker')

/** People who joined with just an invite code get a hidden account on this reserved domain. */
export const isCodeAccount = (email: string | undefined) => !!email?.endsWith('@join.smartstore.invalid')

export interface Store {
  id: string
  name: string
  currency: string
}

export interface Member {
  store_id: string
  user_id: string
  name: string
  role: Role
  active: boolean
  joined_at: string
}

export interface Entry {
  id: string
  store_id: string
  entry_date: string
  item: string
  category: string | null
  unit: string | null
  quantity: number
  unit_price: number
  total: number
  supplier: string | null
  note: string | null
  created_by: string
  created_by_name: string | null
  created_at: string
  edited_at: string | null
  edited_by: string | null
  edited_by_name: string | null
  /** Set when the entry was deleted or replaced by an edit: it stays on the list crossed out and is not counted. */
  voided_at: string | null
  voided_by_name: string | null
  void_reason: 'deleted' | 'edited' | null
  replaces: string | null
  replaced_by: string | null
  /** Made on this phone and still waiting to be sent to the server. */
  pending?: boolean
}

export interface Invite {
  id: string
  code: string
  name: string
  created_at: string
  used_by: string | null
  used_at: string | null
  revoked: boolean
  role: 'worker' | 'admin'
}

/** Numeric columns come back as strings; turn them into numbers. */
export function toEntry(row: Record<string, unknown>): Entry {
  return {
    ...(row as unknown as Entry),
    quantity: Number(row.quantity),
    unit_price: Number(row.unit_price),
    total: Number(row.total),
  }
}

export function errorText(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message)
  return 'Something went wrong. Please try again.'
}

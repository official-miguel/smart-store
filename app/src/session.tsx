import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { isNetworkError } from './offline'
import { AUTH_STORAGE_KEY, supabase } from './supabase'
import type { Member, Role, Store } from './supabase'

interface Membership extends Member {
  store: Store
}

interface SessionValue {
  loading: boolean
  session: Session | null
  memberships: Membership[]
  store: Store | null
  me: Membership | null
  role: Role | null
  isOwner: boolean
  switchStore: (id: string) => void
  reload: () => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<SessionValue | null>(null)
const STORE_KEY = 'smartstore.store'
const MEMBERS_KEY = 'ss.members.'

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
    /* fine */
  }
}

/** The sign-in Supabase saved on this phone for this project (to open at once, and when offline). */
function savedSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) ?? 'null')
    if (s?.user?.id) return s as Session
  } catch {
    /* fine */
  }
  return null
}

function readSaved(): string | null {
  try {
    return localStorage.getItem(STORE_KEY)
  } catch {
    return null
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  // Open straight away with the sign-in and stores saved on this phone; both are checked in the background.
  const [session, setSession] = useState<Session | null>(savedSession)
  const [authReady, setAuthReady] = useState(() => savedSession() !== null)
  const [memberships, setMemberships] = useState<Membership[] | null>(() => {
    const id = savedSession()?.user.id
    return id ? read<Membership[] | null>(MEMBERS_KEY + id, null) : null
  })
  const [storeId, setStoreId] = useState<string | null>(readSaved)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      // With no internet an expired sign-in can't be refreshed; keep using the saved one until it can.
      setSession(data.session ?? (navigator.onLine ? null : savedSession()))
      setAuthReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (!s && event !== 'SIGNED_OUT' && !navigator.onLine) return
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  const reload = useCallback(async () => {
    if (!userId) {
      setMemberships([])
      return
    }
    const { data, error } = await supabase
      .from('ss_members')
      .select('*, store:ss_stores(id, name, currency)')
      .eq('user_id', userId)
      .eq('active', true)
      .order('joined_at')
    if (error) {
      // Couldn't check (no internet or a passing problem): keep this phone's copy of the stores and roles.
      if (!isNetworkError(error)) console.error(error)
      return setMemberships(read<Membership[]>(MEMBERS_KEY + userId, []))
    }
    const list = (data ?? []) as Membership[]
    write(MEMBERS_KEY + userId, list)
    setMemberships(list)
  }, [userId])

  useEffect(() => {
    // A different person signed in: show their saved stores (if any) while the fresh list loads.
    setMemberships(userId ? read<Membership[] | null>(MEMBERS_KEY + userId, null) : null)
    void reload()
  }, [reload, userId])

  useEffect(() => {
    const up = () => void reload()
    window.addEventListener('online', up)
    return () => window.removeEventListener('online', up)
  }, [reload])

  const list = memberships ?? []
  const me = list.find((m) => m.store_id === storeId) ?? list[0] ?? null

  const switchStore = (id: string) => {
    setStoreId(id)
    try {
      localStorage.setItem(STORE_KEY, id)
    } catch {
      /* private mode: fine */
    }
  }

  const value: SessionValue = {
    loading: !authReady || (!!session && memberships === null),
    session,
    memberships: list,
    store: me?.store ?? null,
    me,
    role: me?.role ?? null,
    // Admins have the owner's powers.
    isOwner: me?.role === 'owner' || me?.role === 'admin',
    switchStore,
    reload,
    signOut: async () => {
      await supabase.auth.signOut()
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSession(): SessionValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSession outside provider')
  return v
}

import { LogOut, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Sheet } from '../components/Sheet'
import { SyncCards } from '../components/SyncBar'
import { useSession } from '../session'
import { errorText, isCodeAccount, roleLabel, supabase } from '../supabase'
import { useToast } from '../toast'

export function MoreScreen() {
  const { store, me, isOwner, session, signOut, reload, switchStore } = useSession()
  const toast = useToast()
  const [renaming, setRenaming] = useState(false)
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)

  const rename = async (e: FormEvent) => {
    e.preventDefault()
    if (!store || !value.trim()) return
    const { error } = await supabase.from('ss_stores').update({ name: value.trim() }).eq('id', store.id)
    if (error) return setError(errorText(error))
    await reload()
    toast('Store renamed')
    setRenaming(false)
  }

  const another = async (e: FormEvent) => {
    e.preventDefault()
    if (!value.trim() || !me) return
    const res = creating
      ? await supabase.rpc('ss_create_store', { p_name: value, p_owner_name: me.name })
      : await supabase.rpc('ss_join_store', { p_code: value, p_name: me.name })
    if (res.error) return setError(errorText(res.error))
    switchStore(res.data as string)
    await reload()
    setCreating(false)
    setJoining(false)
  }

  const open = (fn: (v: boolean) => void, initial = '') => {
    setValue(initial)
    setError(null)
    fn(true)
  }

  return (
    <>
      <h1 className="screen-title">More</h1>
      <div className="card">
        <h2 className="card-title">Account</h2>
        <p className="list-title">{me?.name}</p>
        <p className="list-sub">{isCodeAccount(session?.user.email) ? 'Signed in with an invite code' : session?.user.email}</p>
        <p className="list-sub">
          {roleLabel(me?.role)} of {store?.name}
        </p>
      </div>

      <SyncCards account={isCodeAccount(session?.user.email) ? 'invite code' : (session?.user.email ?? '')} />

      <div className="list">
        {isOwner && (
          <button type="button" className="list-row" onClick={() => open(setRenaming, store?.name)}>
            <span className="row-icon"><Pencil size={20} aria-hidden /></span>
            <span className="list-main"><span className="list-title">Rename store</span></span>
          </button>
        )}
        <button type="button" className="list-row" onClick={() => open(setCreating)}>
          <span className="row-icon"><Plus size={20} aria-hidden /></span>
          <span className="list-main">
            <span className="list-title">Open another store</span>
            <span className="list-sub">Run a second branch or business</span>
          </span>
        </button>
        <button type="button" className="list-row" onClick={() => open(setJoining)}>
          <span className="row-icon"><Plus size={20} aria-hidden /></span>
          <span className="list-main"><span className="list-title">Join a store with a code</span></span>
        </button>
      </div>

      <button type="button" className="btn btn-quiet" onClick={() => void signOut()}>
        <LogOut size={20} aria-hidden /> Sign out
      </button>
      <p className="footnote">Smart Store</p>

      {(renaming || creating || joining) && (
        <Sheet
          title={renaming ? 'Rename store' : creating ? 'Open another store' : 'Join a store'}
          onClose={() => { setRenaming(false); setCreating(false); setJoining(false) }}
        >
          <form onSubmit={renaming ? rename : another}>
            <label className="field">
              <span>{joining ? 'Invite code' : 'Store name'}</span>
              <input
                className={joining ? 'code-input' : undefined}
                value={value}
                maxLength={joining ? 6 : 80}
                onChange={(e) => setValue(joining ? e.target.value.toUpperCase() : e.target.value)}
                autoFocus
              />
            </label>
            {error && <p className="field-error">{error}</p>}
            <button type="submit" className="btn btn-primary">{renaming ? 'Save' : creating ? 'Create store' : 'Join'}</button>
          </form>
        </Sheet>
      )}
    </>
  )
}

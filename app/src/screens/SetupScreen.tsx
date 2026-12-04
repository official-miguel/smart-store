import { KeyRound, LogOut, Store } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useSession } from '../session'
import { errorText, supabase } from '../supabase'

/** Shown to a signed-in person who is not yet in any store. */
export function SetupScreen() {
  const { reload, signOut, switchStore, session } = useSession()
  const [mode, setMode] = useState<'pick' | 'create' | 'join'>('pick')
  const [storeName, setStoreName] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim()) return setError('Type your name.')
    setBusy(true)
    const res =
      mode === 'create'
        ? await supabase.rpc('ss_create_store', { p_name: storeName, p_owner_name: name })
        : await supabase.rpc('ss_join_store', { p_code: code, p_name: name })
    setBusy(false)
    if (res.error) return setError(errorText(res.error))
    switchStore(res.data as string)
    await reload()
  }

  return (
    <div className="app">
      <div className="gate-body gate-center">
        <img className="gate-logo" src="/logo.svg" alt="" />
        <h1 className="gate-brand">
          Smart <b>Store</b>
        </h1>
        <p className="gate-tagline">Signed in as {session?.user.email}</p>

        {mode === 'pick' ? (
          <div className="actions gate-form">
            <button type="button" className="action action-primary" onClick={() => setMode('create')}>
              <Store size={28} aria-hidden /> I own a store
            </button>
            <button type="button" className="action" onClick={() => setMode('join')}>
              <KeyRound size={28} aria-hidden /> I have an invite code
            </button>
          </div>
        ) : (
          <form className="gate-form" onSubmit={submit}>
            {mode === 'create' ? (
              <label className="field">
                <span>Store name</span>
                <input value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="e.g. Mama Njeri Stores" required />
              </label>
            ) : (
              <label className="field">
                <span>Invite code</span>
                <input
                  className="code-input"
                  value={code}
                  maxLength={6}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  autoCapitalize="characters"
                  required
                />
              </label>
            )}
            <label className="field">
              <span>Your name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
            </label>
            {error && <p className="field-error">{error}</p>}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'create' ? 'Create my store' : 'Join store'}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setMode('pick')}>
              Back
            </button>
          </form>
        )}

        <button type="button" className="btn btn-quiet gate-second" onClick={() => void signOut()}>
          <LogOut size={20} aria-hidden /> Sign out
        </button>
      </div>
    </div>
  )
}

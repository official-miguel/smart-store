import { ChevronLeft, KeyRound, LogIn, UserPlus } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { PasswordInput } from '../components/PasswordInput'
import { errorText, supabase } from '../supabase'

export function AuthScreen() {
  const [mode, setMode] = useState<'start' | 'in' | 'up' | 'code'>('start')
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  const go = (m: typeof mode) => {
    setMode(m)
    setError(null)
    setNote(null)
  }

  /** Join (or come back) with just the invite code: the server makes or finds a hidden account. */
  const joinWithCode = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (clean.length !== 6) return setError('Type the 6-character code from the owner.')
    setBusy(true)
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ss-code-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_KEY },
        body: JSON.stringify({ code: clean }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || !body.email) {
        setError(body.error ?? 'Could not join. Please try again.')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: body.email, password: body.password })
        if (error) setError(errorText(error))
      }
    } catch {
      setError('No internet connection. Please try again.')
    }
    setBusy(false)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setNote(null)
    if (password.length < 6) return setError('Password must be at least 6 characters.')
    setBusy(true)
    if (mode === 'in') {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) {
        setError(
          /invalid login credentials/i.test(error.message)
            ? 'Wrong email or password. If you use this email in another Trillionaire app, use that password, or tap Forgot password.'
            : /email not confirmed/i.test(error.message)
              ? 'Confirm your email first: tap the link we sent you, then sign in.'
              : errorText(error),
        )
      }
    } else {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: window.location.origin },
      })
      if (error) setError(errorText(error))
      else if (data.user && !data.user.identities?.length) {
        // The email is already registered (for example in another Trillionaire app that shares these logins).
        setMode('in')
        setError('This email already has an account. Sign in with its password, or tap Forgot password to set a new one.')
      } else if (!data.session) {
        setNote('Check your email and tap the link to confirm, then sign in here.')
        setMode('in')
      }
    }
    setBusy(false)
  }

  const forgot = async () => {
    setError(null)
    setNote(null)
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Type your email above first, then tap Forgot password.')
    setBusy(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
    setBusy(false)
    if (error) setError(errorText(error))
    else setNote('If that email has an account, we sent a link to set a new password. Open it on this device.')
  }

  return (
    <div className="app">
      <div className="gate-body gate-center">
        <img className="gate-logo" src="/logo.svg" alt="" />
        <h1 className="gate-brand">
          Smart <b>Store</b>
        </h1>
        <p className="gate-tagline">Track what you buy and keep, day by day.</p>

        {mode === 'start' ? (
          <div className="auth-choices">
            <button type="button" className="btn btn-primary" onClick={() => go('in')}>
              <LogIn size={20} aria-hidden /> I already have an account
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => go('up')}>
              <UserPlus size={20} aria-hidden /> Create account
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => go('code')}>
              <KeyRound size={20} aria-hidden /> Join with invite code
            </button>
          </div>
        ) : mode === 'code' ? (
          <form className="gate-form" onSubmit={joinWithCode}>
            <h2 className="auth-title">Join with invite code</h2>
            <label className="field">
              <span>Invite code</span>
              <input
                className="code-input"
                value={code}
                maxLength={7}
                autoFocus
                autoComplete="off"
                autoCapitalize="characters"
                placeholder="ABC123"
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
            </label>
            <p className="hint-note">No email or password needed. Use the same code to sign back in on any phone.</p>
            {error && <p className="field-error">{error}</p>}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Joining…' : 'Join store'}
            </button>
          </form>
        ) : (
          <form className="gate-form" onSubmit={submit}>
            <h2 className="auth-title">{mode === 'in' ? 'Sign in' : 'Create account'}</h2>
            <label className="field">
              <span>Email</span>
              <input type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label className="field">
              <span>Password</span>
              <PasswordInput
                autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            {mode === 'in' && (
              <button type="button" className="auth-forgot" disabled={busy} onClick={() => void forgot()}>
                Forgot password?
              </button>
            )}
            {error && <p className="field-error">{error}</p>}
            {note && <p className="hint-note">{note}</p>}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}
            </button>
            <button type="button" className="auth-swap" onClick={() => go(mode === 'in' ? 'up' : 'in')}>
              {mode === 'in' ? 'New here? Create account' : 'Already have an account? Sign in'}
            </button>
          </form>
        )}

        {mode !== 'start' && (
          <button type="button" className="auth-back" onClick={() => go('start')}>
            <ChevronLeft size={18} aria-hidden /> Back
          </button>
        )}
        {mode === 'start' && (
        <p className="footnote">
          Owners: create an account, then set up your store.
          <br />
          Got a code from the owner? Tap Join with invite code.
        </p>
        )}
      </div>
    </div>
  )
}

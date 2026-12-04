import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { errorText, recovery, supabase } from '../supabase'
import { useToast } from '../toast'
import { PasswordInput } from './PasswordInput'

/** Shown after opening a "set a new password" email link: the person is signed in and picks a new password. */
export function SetNewPassword() {
  const [open, setOpen] = useState(recovery.pending)
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()

  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener('ss-password-recovery', show)
    return () => window.removeEventListener('ss-password-recovery', show)
  }, [])

  if (!open) return null

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password.length < 6) return setError('Password must be at least 6 characters.')
    if (password !== again) return setError('The two passwords are not the same.')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) return setError(errorText(error))
    recovery.pending = false
    setOpen(false)
    toast('New password saved')
  }

  return (
    <div className="install-backdrop">
      <form className="install-card newpass-card" role="dialog" aria-modal="true" aria-label="Set a new password" onSubmit={save}>
        <h2>Set a new password</h2>
        <p className="install-text">It is used for this email in every Trillionaire app that shares these logins.</p>
        <label className="field">
          <span>New password</span>
          <PasswordInput autoComplete="new-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <label className="field">
          <span>Type it again</span>
          <PasswordInput autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required />
        </label>
        {error && <p className="field-error">{error}</p>}
        <button type="submit" className="btn btn-primary install-btn" disabled={busy}>
          {busy ? 'Saving…' : 'Save new password'}
        </button>
      </form>
    </div>
  )
}

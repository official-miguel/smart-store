import { Copy, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Sheet } from '../components/Sheet'
import { initials } from '../format'
import { useSession } from '../session'
import { errorText, roleLabel, supabase } from '../supabase'
import type { Invite, Member } from '../supabase'
import { useToast } from '../toast'

// The last list of people and codes, saved on this phone so the page shows at once.
const TEAM_KEY = 'ss.team.'
type Team = { members: Member[]; invites: Invite[] }
function savedTeam(storeId: string | undefined): Team {
  try {
    const v = storeId ? localStorage.getItem(TEAM_KEY + storeId) : null
    if (v) return JSON.parse(v) as Team
  } catch {
    /* fine */
  }
  return { members: [], invites: [] }
}

export function WorkersScreen() {
  const { store, me } = useSession()
  const toast = useToast()
  const [members, setMembers] = useState<Member[]>(() => savedTeam(store?.id).members)
  const [invites, setInvites] = useState<Invite[]>(() => savedTeam(store?.id).invites)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [role, setRole] = useState<'worker' | 'admin'>('worker')
  const [newRole, setNewRole] = useState<'worker' | 'admin'>('worker')
  const [newCode, setNewCode] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [error, setError] = useState<string | null>(null)
  const storeId = store?.id

  const load = useCallback(async () => {
    if (!storeId) return
    const [m, i] = await Promise.all([
      supabase.from('ss_members').select('*').eq('store_id', storeId).order('joined_at'),
      supabase.from('ss_invites').select('*').eq('store_id', storeId).is('used_by', null).eq('revoked', false).order('created_at', { ascending: false }),
    ])
    // No internet: keep showing the saved list.
    if (m.error || i.error) return
    const team: Team = { members: (m.data ?? []) as Member[], invites: (i.data ?? []) as Invite[] }
    setMembers(team.members)
    setInvites(team.invites)
    try {
      localStorage.setItem(TEAM_KEY + storeId, JSON.stringify(team))
    } catch {
      /* fine */
    }
  }, [storeId])

  useEffect(() => {
    void load()
  }, [load])

  const createInvite = async (e: FormEvent) => {
    e.preventDefault()
    if (!storeId || !name.trim()) return setError('Type the person’s name.')
    const { data, error } = await supabase.rpc('ss_create_invite', { p_store: storeId, p_name: name, p_role: role })
    if (error) return setError(errorText(error))
    setNewCode(data as string)
    setNewRole(role)
    setName('')
    setError(null)
    void load()
  }

  const copy = (code: string) => {
    const text = `Join ${store?.name} on Smart Store: open ${location.origin}, tap “Join with invite code” and enter ${code}. Keep this code: it signs you back in.`
    void navigator.clipboard?.writeText(text).then(() => toast('Invite copied'))
  }

  const setActive = async (m: Member, active: boolean) => {
    const { error } = await supabase.from('ss_members').update({ active }).eq('store_id', m.store_id).eq('user_id', m.user_id)
    if (error) toast(errorText(error))
    else toast(active ? `${m.name} can use the store again` : `${m.name} removed`)
    setRemoving(null)
    void load()
  }

  const revoke = async (inv: Invite) => {
    await supabase.from('ss_invites').update({ revoked: true }).eq('id', inv.id)
    void load()
  }

  const active = members.filter((m) => m.active)
  const former = members.filter((m) => !m.active)

  return (
    <>
      <h1 className="screen-title">Invite</h1>
      <p className="summary-text">Workers add items today and see earlier days. Admins have the owner’s powers: edit, delete, analysis, receipts and inviting people.</p>

      <section className="actions">
        <button type="button" className="action action-primary" onClick={() => { setAdding(true); setNewCode(null); setRole('worker') }}>
          <UserPlus size={28} aria-hidden /> Invite someone
        </button>
      </section>

      <h2 className="section-title">People in this store</h2>
      <div className="list">
        {active.map((m) => (
          <div key={m.user_id} className="list-row">
            <span className="avatar">{initials(m.name)}</span>
            <span className="list-main">
              <span className="list-title">{m.name}</span>
              <span className="list-sub">{roleLabel(m.role)}</span>
            </span>
            {m.user_id !== me?.user_id && m.role !== 'owner' && (
              <button type="button" className="link-danger" onClick={() => setRemoving(m)}>
                Remove
              </button>
            )}
          </div>
        ))}
      </div>

      {invites.length > 0 && (
        <>
          <h2 className="section-title">Waiting to join</h2>
          <div className="list">
            {invites.map((inv) => (
              <div key={inv.id} className="worker-card">
                <div className="worker-head">
                  <span className="avatar avatar-dim">{initials(inv.name)}</span>
                  <span className="list-main">
                    <span className="list-title">{inv.name}</span>
                    <span className="list-sub">{roleLabel(inv.role)} · code {inv.code}</span>
                  </span>
                  <button type="button" className="icon-btn" aria-label="Copy invite" onClick={() => copy(inv.code)}>
                    <Copy size={20} aria-hidden />
                  </button>
                  <button type="button" className="link-danger" onClick={() => void revoke(inv)}>
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {former.length > 0 && (
        <>
          <h2 className="section-title">Removed</h2>
          <div className="list">
            {former.map((m) => (
              <div key={m.user_id} className="list-row">
                <span className="avatar avatar-dim">{initials(m.name)}</span>
                <span className="list-main">
                  <span className="list-title">{m.name}</span>
                </span>
                <button type="button" className="link-btn" onClick={() => void setActive(m, true)}>
                  Bring back
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {adding && (
        <Sheet title="Invite someone" onClose={() => setAdding(false)}>
          {newCode ? (
            <>
              <div className="invite">
                <span className="invite-label">Invite code</span>
                <span className="invite-code">{newCode}</span>
                <p>
                  They join as <b>{newRole === 'admin' ? 'an Admin' : 'a Worker'}</b>. Ask them to open Smart Store, tap <b>Join with invite code</b> and
                  enter this code. No email or password needed. The code also signs them back in later, so they should keep it private.
                </p>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => copy(newCode)}>
                <Copy size={20} aria-hidden /> Copy invite message
              </button>
              <button type="button" className="btn btn-quiet" onClick={() => setAdding(false)}>
                Done
              </button>
            </>
          ) : (
            <form onSubmit={createInvite}>
              <label className="field">
                <span>Their name</span>
                <input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="e.g. Kamau" />
              </label>
              <div className="field">
                <span>Role</span>
                <div className="segmented" role="group" aria-label="Role">
                  <button type="button" className={`segment ${role === 'worker' ? 'segment-on' : ''}`} aria-pressed={role === 'worker'} onClick={() => setRole('worker')}>
                    Worker
                  </button>
                  <button type="button" className={`segment ${role === 'admin' ? 'segment-on' : ''}`} aria-pressed={role === 'admin'} onClick={() => setRole('admin')}>
                    Admin
                  </button>
                </div>
                <small className="role-hint">
                  {role === 'admin'
                    ? 'Admins have the owner’s powers: edit and delete entries, see analysis, download receipts and invite or remove people.'
                    : 'Workers add items for today and can see earlier days. They can’t edit, delete or see analysis.'}
                </small>
              </div>
              {error && <p className="field-error">{error}</p>}
              <button type="submit" className="btn btn-primary">
                Get invite code
              </button>
            </form>
          )}
        </Sheet>
      )}

      {removing && (
        <Sheet title={`Remove ${removing.name}?`} onClose={() => setRemoving(null)}>
          <p className="sheet-text">They will no longer be able to open this store. Items they entered stay. You can bring them back later.</p>
          <div className="btn-pair">
            <button type="button" className="btn btn-quiet" onClick={() => setRemoving(null)}>Keep</button>
            <button type="button" className="btn btn-danger" onClick={() => void setActive(removing, false)}>Remove</button>
          </div>
        </Sheet>
      )}
    </>
  )
}

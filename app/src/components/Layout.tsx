import { BarChart3, Check, ChevronDown, Home, LogOut, Menu, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useSession } from '../session'
import { roleLabel } from '../supabase'
import { Sheet } from './Sheet'

export function Layout() {
  const { store, me, memberships, isOwner, switchStore, signOut } = useSession()
  const [switching, setSwitching] = useState(false)
  if (!store || !me) return null

  const tabs = [
    { to: '/', label: 'Today', icon: Home },
    ...(isOwner
      ? [
          { to: '/analysis', label: 'Analysis', icon: BarChart3 },
          { to: '/workers', label: 'Invite', icon: UserPlus },
        ]
      : []),
    { to: '/more', label: 'More', icon: Menu },
  ]

  return (
    <div className="app">
      <div className="top-sticky">
        <header className="topbar">
          <button type="button" className="ctx-btn" onClick={() => setSwitching(true)}>
            <img src="/logo.svg" alt="" width={32} height={32} />
            <span className="ctx-text">
              <span className="ctx-name">{store.name}</span>
              <span className="ctx-sub">
                {me.name} · {roleLabel(me.role)}
              </span>
            </span>
            <ChevronDown size={20} aria-hidden />
          </button>
        </header>
      </div>

      <main className="content">
        <Outlet />
      </main>

      <nav className="bottombar">
        {tabs.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className="tab">
            <Icon size={24} aria-hidden />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {switching && (
        <Sheet title="Your stores" onClose={() => setSwitching(false)}>
          <div className="list list-gap">
            {memberships.map((m) => {
              const current = m.store_id === store.id
              return (
                <button
                  key={m.store_id}
                  type="button"
                  className="list-row"
                  aria-current={current || undefined}
                  onClick={() => {
                    switchStore(m.store_id)
                    setSwitching(false)
                  }}
                >
                  <span className="list-main">
                    <span className="list-title">{m.store.name}</span>
                    <span className="list-sub">{roleLabel(m.role)}</span>
                  </span>
                  {current && <Check size={22} className="ink-green" aria-hidden />}
                </button>
              )
            })}
          </div>
          <button type="button" className="btn btn-quiet" onClick={() => void signOut()}>
            <LogOut size={20} aria-hidden /> Sign out
          </button>
        </Sheet>
      )}
    </div>
  )
}

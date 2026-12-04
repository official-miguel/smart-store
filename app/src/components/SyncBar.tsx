import { RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { flush, useSyncStatus } from '../offline'
import { useToast } from '../toast'

/** No bar on screen: entries show "Not synced" themselves. This only shows a message when syncing finishes or fails. */
export function SyncToasts() {
  const toast = useToast()
  useEffect(() => {
    const onError = (e: Event) => toast((e as CustomEvent<string>).detail)
    const onSynced = () => toast('All changes synced')
    window.addEventListener('ss-sync-error', onError)
    window.addEventListener('ss-synced-all', onSynced)
    return () => {
      window.removeEventListener('ss-sync-error', onError)
      window.removeEventListener('ss-synced-all', onSynced)
    }
  }, [toast])
  return null
}

/** "Backup and sync" and "Connection" cards for the More page. */
export function SyncCards({ account }: { account: string }) {
  const { online, waiting, syncing } = useSyncStatus()
  const changes = `${waiting} ${waiting === 1 ? 'change' : 'changes'}`

  const status = syncing
    ? { dot: 'dot-warn', text: 'Syncing…' }
    : waiting
      ? { dot: 'dot-warn', text: `${changes} not synced` }
      : { dot: 'dot-ok', text: 'All synced' }

  return (
    <>
      <div className="card sync-card">
        <h2 className="card-title">Backup and sync</h2>
        <p className="status-line">
          <span className={`status-dot ${status.dot}`} aria-hidden /> {status.text}
        </p>
        <p className="list-sub">
          {waiting && !online ? 'Saved on this phone. They will sync when it is back online.' : `Backing up as ${account}`}
        </p>
        <button type="button" className="sync-now" disabled={!online || syncing || !waiting} onClick={() => void flush()}>
          <RefreshCw size={18} className={syncing ? 'spin' : ''} aria-hidden /> Sync now
        </button>
      </div>

      <div className="card sync-card">
        <h2 className="card-title">Connection</h2>
        <p className="status-line">
          <span className={`status-dot ${online ? 'dot-ok' : 'dot-off'}`} aria-hidden /> {online ? 'Online' : 'Offline'}
        </p>
      </div>
    </>
  )
}

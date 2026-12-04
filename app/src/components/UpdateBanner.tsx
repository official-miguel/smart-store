import { RefreshCw } from 'lucide-react'
import { applyUpdate, useUpdateReady } from '../update'

/** Small note when a new version is out and the app could not switch by itself (e.g. you were typing). */
export function UpdateBanner() {
  const ready = useUpdateReady()
  if (!ready) return null
  return (
    <div className="update-banner" role="status">
      <span>A new version of Smart Store is ready.</span>
      <button type="button" onClick={applyUpdate}>
        <RefreshCw size={16} aria-hidden /> Update
      </button>
    </div>
  )
}

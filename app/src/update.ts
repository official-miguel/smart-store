/**
 * Keeps installed copies (home screen on iPhone and Android) on the newest version.
 *
 * Each build has an id. The app asks the server for /version.json when it opens, when it comes
 * back to the screen, and every 30 minutes. If the server has a newer build, the app reloads into
 * it when that is safe (nothing being typed or open), otherwise it offers an "Update" button.
 */
import { useEffect, useState } from 'react'

const CHECK_EVERY_MS = 30 * 60 * 1000
let ready = false
const listeners = new Set<() => void>()

async function serverBuild(): Promise<string | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return null
    return ((await res.json()) as { build?: string }).build ?? null
  } catch {
    return null // offline: try again later
  }
}

/** Nothing half-done on screen: no open panel or dialog, and no box being typed in. */
function safeToReload(): boolean {
  const active = document.activeElement
  const typing = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement
  return !typing && !document.querySelector('[role="dialog"]')
}

export function applyUpdate() {
  window.location.reload()
}

let latest: string | null = null
const TRIED_KEY = 'ss.update-tried'

/** Switch on its own only once per new version, so a slow server cache can never cause a reload loop. */
function autoApply() {
  try {
    if (sessionStorage.getItem(TRIED_KEY) === latest) return false
    sessionStorage.setItem(TRIED_KEY, latest ?? '')
  } catch {
    return false
  }
  applyUpdate()
  return true
}

async function check(resuming: boolean) {
  if (!ready) {
    const build = await serverBuild()
    if (!build || build === __BUILD_ID__) return
    latest = build
    ready = true
    // Fetch the new offline copy in the background.
    void navigator.serviceWorker?.getRegistration().then((r) => r?.update())
  }
  if (resuming && safeToReload() && autoApply()) return
  listeners.forEach((l) => l())
}

/** Registers the offline copy and starts watching for new versions (built app only). */
export function startUpdates() {
  if (!import.meta.env.PROD) return
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    })
  }
  void check(true)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check(true)
  })
  window.addEventListener('online', () => void check(false))
  window.setInterval(() => void check(false), CHECK_EVERY_MS)
}

/** True once a newer version is waiting (shows the Update button). */
export function useUpdateReady(): boolean {
  const [isReady, setReady] = useState(ready)
  useEffect(() => {
    const l = () => setReady(true)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return isReady
}

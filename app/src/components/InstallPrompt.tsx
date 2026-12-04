import { Download, EllipsisVertical, Share, SquarePlus, X } from 'lucide-react'
import { useEffect, useState } from 'react'

/** Chrome/Edge/Samsung on Android (and desktop) hand us this event when the app can be installed. */
interface InstallEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const INSTALLED_KEY = 'ss.installed'
const LATER_KEY = 'ss.install-later'

/** True when the app is open from the home screen (installed), not in a browser tab. */
export function isInstalledApp(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

type Platform = 'ios' | 'android-manual' | 'other'

function platform(): Platform {
  const ua = navigator.userAgent
  const iOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  if (iOS) return 'ios'
  // Firefox on Android can install but never sends the install event, so show the steps instead.
  if (/Android/i.test(ua) && /Firefox/i.test(ua)) return 'android-manual'
  return 'other'
}

/** Android Chrome can tell us if this app is already on the phone (even when opened in the browser). */
async function alreadyOnPhone(): Promise<boolean> {
  const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> }
  if (!nav.getInstalledRelatedApps) return false
  try {
    return (await nav.getInstalledRelatedApps()).length > 0
  } catch {
    return false
  }
}

const neverAsk = () => {
  try {
    localStorage.setItem(INSTALLED_KEY, '1')
  } catch {
    /* ignore */
  }
}

/**
 * Asks people who open Smart Store in a browser to put it on their home screen.
 * Never shows inside the installed app, after it was installed from here, or after "I already have it".
 * "Not now" hides it until the app is opened again.
 */
export function InstallPrompt() {
  const [mode, setMode] = useState<'prompt' | 'ios' | 'android-manual' | null>(null)
  const [event, setEvent] = useState<InstallEvent | null>(null)

  useEffect(() => {
    if (isInstalledApp()) {
      neverAsk()
      return
    }
    if (localStorage.getItem(INSTALLED_KEY) || sessionStorage.getItem(LATER_KEY)) return

    // Android/desktop Chrome: only offered when the app is NOT installed yet.
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvent(e as InstallEvent)
      setMode('prompt')
    }
    const onInstalled = () => {
      neverAsk()
      setMode(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)

    // iPhone / iPad and Firefox have no install button for websites: show the steps after a moment.
    const timer = window.setTimeout(async () => {
      if (await alreadyOnPhone()) return neverAsk()
      const p = platform()
      if (p !== 'other') setMode((m) => m ?? p)
    }, 1500)

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
      window.clearTimeout(timer)
    }
  }, [])

  if (!mode) return null

  const later = () => {
    try {
      sessionStorage.setItem(LATER_KEY, '1')
    } catch {
      /* ignore */
    }
    setMode(null)
  }
  const have = () => {
    neverAsk()
    setMode(null)
  }
  const install = async () => {
    if (!event) return
    await event.prompt()
    const { outcome } = await event.userChoice
    setEvent(null)
    if (outcome === 'accepted') have()
    else later()
  }

  return (
    <div className="install-backdrop" onClick={later}>
      <div className="install-card" role="dialog" aria-modal="true" aria-label="Install Smart Store" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="install-close" aria-label="Not now" onClick={later}>
          <X size={20} aria-hidden />
        </button>
        <img className="install-icon" src="/icon-192.png" alt="" />
        <h2>Get the Smart Store app</h2>
        <p className="install-text">Add it to your home screen to open it like an app, quickly and even with no internet.</p>

        {mode === 'prompt' && (
          <button type="button" className="btn btn-primary install-btn" onClick={() => void install()}>
            <Download size={20} aria-hidden /> Install app
          </button>
        )}

        {mode === 'ios' && (
          <ol className="install-steps">
            <li>
              Tap <Share size={18} aria-label="Share" className="install-glyph" /> <b>Share</b> in the browser bar
            </li>
            <li>
              Choose <SquarePlus size={18} aria-hidden className="install-glyph" /> <b>Add to Home Screen</b>
            </li>
            <li>
              Tap <b>Add</b>
            </li>
          </ol>
        )}

        {mode === 'android-manual' && (
          <ol className="install-steps">
            <li>
              Tap the <EllipsisVertical size={18} aria-label="menu" className="install-glyph" /> <b>menu</b>
            </li>
            <li>
              Choose <b>Install</b> or <b>Add to Home screen</b>
            </li>
          </ol>
        )}

        {mode !== 'prompt' && (
          <button type="button" className="btn btn-quiet install-btn" onClick={have}>
            I already have it
          </button>
        )}
        <button type="button" className="install-later" onClick={later}>
          Not now
        </button>
      </div>
    </div>
  )
}

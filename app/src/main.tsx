import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { SessionProvider } from './session'
import './theme.css'
import './extra.css'
import { SyncToasts } from './components/SyncBar'
import { startSync } from './offline'
import { ToastProvider } from './toast'

// Send anything saved offline, now and whenever the internet comes back.
startSync()

// Keep a copy of the app on the phone so it opens with no internet (built app only).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js')
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessionProvider>
      <ToastProvider>
        <SyncToasts />
        <App />
      </ToastProvider>
    </SessionProvider>
  </StrictMode>,
)

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { SessionProvider } from './session'
import './theme.css'
import './extra.css'
import { InstallPrompt } from './components/InstallPrompt'
import { SetNewPassword } from './components/SetNewPassword'
import { SyncToasts } from './components/SyncBar'
import { UpdateBanner } from './components/UpdateBanner'
import { startSync } from './offline'
import { configMissing } from './supabase'
import { ToastProvider } from './toast'
import { startUpdates } from './update'

// Keep a copy of the app on the phone so it opens with no internet, and keep it up to date (built app only).
startUpdates()

const root = createRoot(document.getElementById('root')!)

if (configMissing) {
  // Built without the Supabase settings: say what to fix instead of showing a blank page.
  root.render(
    <div className="app">
      <div className="gate-body gate-center">
        <img className="gate-logo" src="/logo.svg" alt="" />
        <h1 className="gate-brand">
          Smart <b>Store</b>
        </h1>
        <div className="gate-form setup-missing">
          <h2 className="auth-title">App not set up yet</h2>
          <p>
            Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_KEY</code> to the hosting site's environment
            variables (on Vercel: Settings → Environment Variables), then redeploy.
          </p>
        </div>
      </div>
    </div>,
  )
} else {
  // Send anything saved offline, now and whenever the internet comes back.
  startSync()

  root.render(
    <StrictMode>
      <SessionProvider>
        <ToastProvider>
          <SyncToasts />
          <InstallPrompt />
          <SetNewPassword />
          <UpdateBanner />
          <App />
        </ToastProvider>
      </SessionProvider>
    </StrictMode>,
  )
}

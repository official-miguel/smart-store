/// <reference types="vite/client" />
/** Id of this build (set at build time); compared with /version.json to spot updates. */
declare const __BUILD_ID__: string
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_KEY: string
}

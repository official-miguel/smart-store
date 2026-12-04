import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

// One id per build. Installed apps compare it with /version.json to know an update is out.
const BUILD_ID = new Date().toISOString().replace(/\D/g, '').slice(0, 14)

/** Writes /version.json and stamps the service worker, so every deploy is a new version on phones. */
function versionStamp(): Plugin {
  let outDir = 'dist'
  return {
    name: 'version-stamp',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) })
    },
    closeBundle() {
      const sw = resolve(outDir, 'sw.js')
      writeFileSync(sw, readFileSync(sw, 'utf8').replace("const BUILD = 'dev'", `const BUILD = '${BUILD_ID}'`))
    },
  }
}

export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [react(), versionStamp()],
})

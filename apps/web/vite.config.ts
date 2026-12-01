import { randomUUID } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const api = { target: 'http://127.0.0.1:8787', ws: true }

export default defineConfig(({ command }) => {
  const buildId = command === 'build' ? randomUUID() : null
  return {
    define: { __APP_BUILD_ID__: JSON.stringify(buildId) },
    plugins: [react(), {
      name: 'app-build-version',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ buildId }) })
      },
    }],
    server: { proxy: { '/api': api } },
    preview: { proxy: { '/api': api } },
  }
})

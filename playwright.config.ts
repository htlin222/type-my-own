import { defineConfig } from '@playwright/test'

// PW_CHANNEL=chrome uses an installed Chrome instead of Playwright's own download.
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5173', channel: process.env.PW_CHANNEL || undefined, trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'npm run db:local && npm run dev -w @tmo/api',
      url: 'http://127.0.0.1:8787/api/me',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: 'npm run preview -w @tmo/web -- --host 127.0.0.1',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
})

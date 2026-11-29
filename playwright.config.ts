import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30000,
  retries: 0,
  // End-to-end scenarios share one disposable demo tenant and reconcile totals.
  workers: 1,
  use: { baseURL: 'http://localhost:8443', channel: 'chromium', headless: true, actionTimeout: 10000, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  reporter: 'list',
})

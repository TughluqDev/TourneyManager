import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 120_000,
  use: {
    channel: process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    baseURL: process.env.FIELDOPS_URL || 'http://127.0.0.1:8080',
    viewport: { width: 1536, height: 960 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
})

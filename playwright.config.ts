import { defineConfig } from '@playwright/test'

/**
 * Browser tests against the real backend. Needs DATABASE_URL (any empty PostgreSQL database; it migrates itself).
 * E2E_HOSTED=1 tests the production build in hosted mode, as deployed, instead of the dev servers.
 */
const hosted = !!process.env.E2E_HOSTED

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    // Optional: use an installed Chrome instead of `npx playwright install chromium`.
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {},
  },
  webServer: [
    {
      command: hosted ? 'npm --prefix backend run build && npm --prefix backend run start:hosted' : 'npm --prefix backend run start',
      env: hosted ? { NODE_ENV: 'production', APP_MODE: 'demo' } : {},
      url: 'http://127.0.0.1:3000/api/v1/health',
      reuseExistingServer: !hosted,
      timeout: 60_000,
    },
    {
      command: hosted ? 'npm run build && npm run preview -- --port 5173 --strictPort' : 'npm run dev -- --port 5173 --strictPort',
      url: 'http://localhost:5173',
      reuseExistingServer: !hosted,
      timeout: 60_000,
    },
  ],
})

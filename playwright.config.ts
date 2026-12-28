import { defineConfig } from '@playwright/test'

/**
 * Browser tests against the real backend, with Claude replaced by e2e/stub-claude.mjs: they never call the paid API.
 * Needs DATABASE_URL (any empty PostgreSQL database; it migrates itself).
 * E2E_HOSTED=1 tests the production build in hosted mode, as deployed, instead of the dev servers.
 */
const hosted = !!process.env.E2E_HOSTED

// The test database outlives a run, so the daily page limit must not run out here. It is tested in backend/test.
const stubbed = { ANTHROPIC_API_KEY: 'stub', ANTHROPIC_BASE_URL: 'http://127.0.0.1:3999', DEMO_PDF_PAGES_PER_DAY: '1000000' }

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
    { command: 'node e2e/stub-claude.mjs', url: 'http://127.0.0.1:3999', reuseExistingServer: false },
    {
      command: hosted ? 'npm --prefix backend run build && npm --prefix backend run start:hosted' : 'npm --prefix backend run start',
      env: { ...(hosted ? { NODE_ENV: 'production', APP_MODE: 'demo' } : {}), ...stubbed },
      url: 'http://127.0.0.1:3000/api/v1/health',
      reuseExistingServer: false, // a running dev server may hold a real API key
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

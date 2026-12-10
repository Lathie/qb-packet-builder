import { defineConfig } from '@playwright/test';

try { process.loadEnvFile('.env.local'); } catch { /* CI provides env */ }

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 60_000,
  expect: { timeout: 8_000 },
  workers: 1,
  use: { baseURL: 'http://localhost:3000', viewport: { width: 1440, height: 900 } },
  webServer: { command: 'npm run dev', url: 'http://localhost:3000/login', reuseExistingServer: true, timeout: 120_000 },
});

import { defineConfig, devices } from '@playwright/test';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
if(!process.env.FULL_SAAS_E2E_DIR)throw Error('Use npm run test:e2e for isolated local tests.');
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  use: { baseURL: 'http://127.0.0.1:5173', trace: 'retain-on-failure', launchOptions: { executablePath } },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    { command: 'npm run build:web && node scripts/e2e-api.mjs', url: 'http://127.0.0.1:8787/api/health', reuseExistingServer: false, timeout: 120_000 },
    { command: 'npm run dev:web', url: 'http://127.0.0.1:5173', reuseExistingServer: false, timeout: 120_000 },
  ],
});

import { defineConfig,devices } from '@playwright/test';
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
export default defineConfig({
  testDir:'./tests',testMatch:'**/pwa.browser.ts',
  use:{baseURL:'http://127.0.0.1:6008',serviceWorkers:'allow',launchOptions:{executablePath}},
  projects:[
    {name:'desktop',use:{...devices['Desktop Chrome']}},
    {name:'mobile',use:{...devices['Pixel 7']}},
  ],
  webServer:{
    command:'npm exec --workspace @full-saas/web -- vite preview --host 127.0.0.1 --port 6008 --strictPort',
    url:'http://127.0.0.1:6008/',reuseExistingServer:false,timeout:60_000,
  },
});

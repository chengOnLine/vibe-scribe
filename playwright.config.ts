import { defineConfig } from '@playwright/test'

/**
 * E2E 测试配置：
 * - 使用系统 Chrome（channel: chrome，无需下载浏览器）
 * - baseURL 指向前端 dev server（需先启动 npm run dev:web + dev:api）
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome',
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  reporter: [['list']],
})

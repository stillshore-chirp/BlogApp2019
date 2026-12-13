import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  timeout: 90000,
  expect: { timeout: 10000 },
  workers: 1,
  retries: 0,
  reporter: "line",
  use: {
    baseURL: "http://localhost:3000",
    trace: "off",
    screenshot: "off",
    video: "off",
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
  },
  projects: [
    {
      name: "desktop",
      testMatch: ["journey.spec.ts", "restart.spec.ts"],
      use: { viewport: { width: 1360, height: 940 } },
    },
    {
      name: "mobile",
      testMatch: "journey.spec.ts",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    { name: "layout", testMatch: "grid.spec.ts" },
  ],
});

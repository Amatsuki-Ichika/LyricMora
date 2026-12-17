// @ts-check
const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests",
  timeout: 30000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:8791",
    viewport: { width: 1440, height: 900 },
    headless: true,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined
    }
  },
  webServer: {
    command: "python -m http.server 8791 --bind 127.0.0.1",
    url: "http://127.0.0.1:8791/index.html",
    reuseExistingServer: true,
    timeout: 15000
  }
});

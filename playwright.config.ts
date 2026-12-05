import { defineConfig, devices } from '@playwright/test';

// PW_CHROMIUM_PATH: caminho de um Chromium já instalado (útil em ambientes sem `playwright install`).
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;
const launchOptions = executablePath ? { executablePath } : {};

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173/odontovoz/app/',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    serviceWorkers: 'block',
  },
  webServer: {
    // serve dist/ como no GitHub Pages: página de venda em /odontovoz/ e app em /odontovoz/app/
    command: 'npm run build && node scripts/servir.mjs',
    url: 'http://localhost:4173/odontovoz/app/',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  projects: [
    { name: 'celular', use: { ...devices['Pixel 7'], launchOptions } },
    { name: 'computador', use: { ...devices['Desktop Chrome'], launchOptions } },
  ],
});

// Einstellungen für die Logiktests mit Vitest. Die Browsertests in e2e/ laufen mit Playwright.
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
})

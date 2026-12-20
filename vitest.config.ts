// Einstellungen für die Logiktests mit Vitest. Die Browsertests in e2e/ laufen mit Playwright.
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { defineConfig } from 'vitest/config'
import { svelte } from '@sveltejs/vite-plugin-svelte'

export default defineConfig({
  // Übersetzt Module mit Runen wie die Sprachwahl in sprache.svelte.ts
  plugins: [svelte()],
  test: { include: ['tests/**/*.test.ts'] },
})

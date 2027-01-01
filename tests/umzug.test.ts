// Tests: Die App läuft unter jeder Adresse und erkennt die alte Seite
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { istAlteAdresse } from '../src/umzug'

describe('Umzug zu GitHub Pages', () => {
  it('erkennt nur die Seite bei Railway als alte Adresse', () => {
    expect(istAlteAdresse('zugkraft-production.up.railway.app')).toBe(true)
    expect(istAlteAdresse('sadtheory.github.io')).toBe(false)
    expect(istAlteAdresse('localhost')).toBe(false)
  })

  it('hat keine Pfade ab der Wurzel, sonst fehlen die Dateien unter /zugkraft/', () => {
    const manifest = readFileSync('public/manifest.webmanifest', 'utf8')
    expect(manifest).not.toMatch(/"\//)
    // Den Einstieg src/main.ts ersetzt Vite beim Bauen selbst
    expect(readFileSync('index.html', 'utf8').replace('/src/main.ts', '')).not.toMatch(/(href|src)="\//)
  })
})

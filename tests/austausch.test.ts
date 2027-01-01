// Tests: Eine Sicherungsdatei wird beim Einlesen geprüft
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { describe, expect, it } from 'vitest'
import { einlesen } from '../src/lernen/austausch'

const fsrs = {
  due: '2026-12-20T10:00:00.000Z', stability: 3, difficulty: 5, elapsed_days: 1, scheduled_days: 3,
  reps: 2, lapses: 1, state: 2, last_review: '2026-12-17T10:00:00.000Z',
}
const karte = { farbe: 'white', linie: ['e4', 'e5'], san: 'Nf3', quelle: 'pgn', fsrs }
const lesen = (karten: unknown[]) =>
  einlesen(new File([JSON.stringify({ format: 'zugkraft-lernkarten', version: 1, karten })], 'sicherung.json'))

describe('Sicherung einlesen', () => {
  it('übernimmt den Lernstand einer gültigen Karte', async () => {
    const { karten, fehlerhaft } = await lesen([karte])
    expect(fehlerhaft).toHaveLength(0)
    expect(karten[0].fsrs).toMatchObject({ stability: 3, difficulty: 5, reps: 2, lapses: 1, state: 2 })
  })

  it('verwirft unbekannte Felder und ersetzt kaputte Zahlen durch 0', async () => {
    const { karten } = await lesen([{ ...karte, fsrs: { ...fsrs, stability: 'viel', lapses: -4, fremd: '<b>x</b>' } }])
    expect(karten[0].fsrs).toMatchObject({ stability: 0, lapses: 0 })
    expect(karten[0].fsrs).not.toHaveProperty('fremd')
  })

  it('lehnt unmögliche Züge und einen unbekannten Zustand ab', async () => {
    const { karten, fehlerhaft } = await lesen([
      { ...karte, san: 'Qh8' },
      { ...karte, linie: ['e5', 'e4'] },
      { ...karte, fsrs: { ...fsrs, state: 9 } },
    ])
    expect(karten).toHaveLength(0)
    expect(fehlerhaft).toHaveLength(3)
  })
})

// Tests für die Erinnerung an eine Sicherung
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { erinnerungNoetig, SICHERN_AB_KARTEN, SICHERUNG_TAGE } from '../src/lernen/sicherung.svelte'

const TAG = 24 * 60 * 60 * 1000
const jetzt = Date.UTC(2026, 11, 20)

describe('erinnerungNoetig', () => {
  it('schweigt bei wenigen Karten', () => {
    expect(erinnerungNoetig(SICHERN_AB_KARTEN - 1, 0, 0, jetzt)).toBe(false)
  })
  it('erinnert, wenn noch nie gesichert wurde', () => {
    expect(erinnerungNoetig(SICHERN_AB_KARTEN, 0, 0, jetzt)).toBe(true)
  })
  it('schweigt nach einer frischen Sicherung', () => {
    expect(erinnerungNoetig(100, jetzt - 3 * TAG, 0, jetzt)).toBe(false)
  })
  it('schweigt nach "Später"', () => {
    expect(erinnerungNoetig(100, 0, jetzt - 3 * TAG, jetzt)).toBe(false)
  })
  it('erinnert wieder nach Ablauf der Frist', () => {
    expect(erinnerungNoetig(100, jetzt - (SICHERUNG_TAGE + 1) * TAG, jetzt - (SICHERUNG_TAGE + 1) * TAG, jetzt)).toBe(true)
  })
})

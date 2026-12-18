// Tests: Wiederholungsplan mit FSRS
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { bewerte, faelligeKarten, istNeu } from '../src/srs/scheduler'
import { kartenAusLinie } from '../src/repertoire/karten'

const jetzt = new Date('2026-06-01T12:00:00Z')
const [karte] = kartenAusLinie(['e4'], 'white')

describe('Wiederholungsplan', () => {
  it('neue Karten sind sofort fällig', () => {
    expect(istNeu(karte)).toBe(true)
    expect(faelligeKarten([karte], new Date(Date.now() + 1000))).toHaveLength(1)
  })

  it('eine richtige Antwort schiebt die Karte weiter hinaus als eine falsche', () => {
    const falsch = bewerte(karte, false, false, jetzt)
    const richtig = bewerte(karte, true, false, jetzt)
    expect(new Date(richtig.fsrs.due).getTime()).toBeGreaterThan(new Date(falsch.fsrs.due).getTime())
    expect(istNeu(richtig)).toBe(false)
  })

  it('Zögern zählt schwächer als eine flüssige Antwort', () => {
    const gut = bewerte(karte, true, false, jetzt)
    const schwer = bewerte(karte, true, true, jetzt)
    expect(new Date(gut.fsrs.due).getTime()).toBeGreaterThanOrEqual(new Date(schwer.fsrs.due).getTime())
  })

  it('liefert fällige Karten, die überfälligste zuerst', () => {
    const spaet = { ...karte, id: 'a', fsrs: { ...karte.fsrs, due: new Date('2026-05-30') } }
    const frueh = { ...karte, id: 'b', fsrs: { ...karte.fsrs, due: new Date('2026-05-01') } }
    const zukunft = { ...karte, id: 'c', fsrs: { ...karte.fsrs, due: new Date('2026-07-01') } }
    expect(faelligeKarten([spaet, zukunft, frueh], jetzt).map((k) => k.id)).toEqual(['b', 'a'])
  })
})

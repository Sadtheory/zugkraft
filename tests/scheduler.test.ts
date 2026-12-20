// Tests: Wiederholungsplan mit FSRS
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { bewerte, faelligeKarten, istNeu, istSchwer, SCHWER_AB_VERGESSEN } from '../src/srs/scheduler'
import { kartenAusLinie } from '../src/repertoire/karten'

const jetzt = new Date('2026-06-01T12:00:00Z')
const [karte] = kartenAusLinie(['e4'], 'white')

describe('Schwierige Karten', () => {
  it('Fehler beim ersten Lernen zählen nicht als vergessen', () => {
    let k = karte
    for (let i = 0; i < 5; i++) k = bewerte(k, false, false, jetzt)
    expect(k.fsrs.lapses).toBe(0)
    expect(istSchwer(k)).toBe(false)
  })

  it('jedes Vergessen einer gelernten Karte zählt, ab der Schwelle ist sie schwierig', () => {
    let k = karte
    let zeit = jetzt.getTime()
    for (let runde = 1; runde <= SCHWER_AB_VERGESSEN; runde++) {
      // Richtig beantworten, bis die Karte als gelernt gilt, dann vergessen
      for (let i = 0; i < 4; i++) {
        zeit = Math.max(zeit, new Date(k.fsrs.due).getTime()) + 1000
        k = bewerte(k, true, false, new Date(zeit))
      }
      zeit = new Date(k.fsrs.due).getTime() + 1000
      k = bewerte(k, false, false, new Date(zeit))
      expect(k.fsrs.lapses).toBe(runde)
    }
    expect(istSchwer(k)).toBe(true)
  })
})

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

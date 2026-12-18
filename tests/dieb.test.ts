// Tests: Repertoire eines anderen Spielers klauen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { baueSpielerBaum, klaue } from '../src/analyse/dieb'
import { spiel } from './hilfen'

const partien = [
  spiel('1', 'e4 e5 Nf3 Nc6', 'black', 'white', 'opfer'),
  spiel('2', 'e4 e5 Nf3 Nc6', 'black', 'white', 'opfer'),
  spiel('3', 'e4 c5 Nf3 d6', 'black', 'black', 'opfer'),
  spiel('4', 'd4 d5 c4', 'black', undefined, 'opfer'),
  spiel('5', 'e4 e5', 'white', undefined, 'opfer'),
]

describe('Repertoire klauen', () => {
  const baum = baueSpielerBaum(partien, 'Opfer', 'black')

  it('nimmt nur Partien mit der gewählten Farbe', () => {
    expect(baum.partien).toBe(4)
    expect(baum.uebersprungen).toBe(1)
  })

  it('wählt im Modus "häufig" den meistgespielten Zug', () => {
    const beute = klaue(baum, { start: ['e4'], modus: 'haeufig', bisHalbzug: 4, minPartien: 1 })
    expect(beute?.zuege.map((z) => z.knoten.san)).toEqual(['e5'])
    expect(beute?.partien).toBe(3)
  })

  it('wählt im Modus "Erfolg" den Zug mit den meisten Punkten', () => {
    const beute = klaue(baum, { start: ['e4'], modus: 'erfolg', bisHalbzug: 4, minPartien: 1 })
    expect(beute?.zuege.map((z) => z.knoten.san)).toEqual(['c5'])
  })

  it('gibt null zurück, wenn der Startzug nie vorkam', () => {
    expect(klaue(baum, { start: ['c4'], modus: 'haeufig', bisHalbzug: 4, minPartien: 1 })).toBeNull()
  })
})

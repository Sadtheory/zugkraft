// Tests: Trainingssitzung und Bündelung nach Varianten
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { Sitzung, nachVarianten } from '../src/training/sitzung'
import { kartenAusLinie } from '../src/repertoire/karten'
import type { Lernkarte } from '../src/repertoire/typen'

const weg = (k: Lernkarte) => [...k.linie, k.san].join(' ')
const spaeter = new Date(Date.now() + 60_000)

describe('Bündelung nach Varianten', () => {
  it('ordnet erst Weiß, dann Schwarz und folgt jeder Linie Zug für Zug', () => {
    const karten = [
      ...kartenAusLinie(['e4', 'c5'], 'black'),
      ...kartenAusLinie(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'white'),
      ...kartenAusLinie(['d4', 'd5', 'c4'], 'white'),
    ]
    expect(nachVarianten(karten).map(weg)).toEqual([
      'd4',
      'd4 d5 c4',
      'e4',
      'e4 e5 Nf3',
      'e4 e5 Nf3 Nc6 Bb5',
      'e4 c5',
    ])
  })

  it('verändert die übergebene Liste nicht', () => {
    const karten = kartenAusLinie(['e4', 'e5', 'Nf3'], 'white').reverse()
    const vorher = karten.map(weg)
    nachVarianten(karten)
    expect(karten.map(weg)).toEqual(vorher)
  })
})

describe('Sitzung', () => {
  it('fragt nur fällige Karten ab, mit "alle" auch die übrigen', () => {
    const karten = kartenAusLinie(['e4', 'e5', 'Nf3'], 'white')
    karten[1] = { ...karten[1], fsrs: { ...karten[1].fsrs, due: new Date(Date.now() + 86_400_000) } }
    expect(new Sitzung(karten, spaeter).offen).toBe(1)
    expect(new Sitzung(karten, spaeter, true).offen).toBe(2)
  })

  it('zählt richtige und falsche Antworten', () => {
    const sitzung = new Sitzung(kartenAusLinie(['e4', 'e5', 'Nf3'], 'white'), spaeter)
    expect(sitzung.aktuelle?.san).toBe('e4')
    sitzung.antworte('e4')
    sitzung.antworte('Bc4')
    expect(sitzung.richtig).toBe(1)
    expect(sitzung.falsch).toBe(1)
  })

  it('rechnet mit dem neueren Lernstand aus einem anderen Tab weiter', () => {
    const karten = kartenAusLinie(['e4'], 'white')
    const dort = new Sitzung(karten, spaeter).antworte('e4')!
    const hier = new Sitzung(karten, spaeter)
    expect(hier.antworte('e4', false, dort)?.fsrs.reps).toBe(2)
    // Ein älterer Stand in der Kartei zählt nicht
    expect(new Sitzung([dort], new Date(Date.now() + 1e10)).antworte('e4', false, karten[0])?.fsrs.reps).toBe(2)
  })

  it('stellt eine falsch beantwortete Karte am Ende der Runde noch einmal', () => {
    const sitzung = new Sitzung(kartenAusLinie(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'white'), spaeter)
    sitzung.antworte('d4')
    expect(sitzung.offen).toBe(3)
    sitzung.antworte('Nf3')
    sitzung.antworte('Bb5')
    expect(sitzung.aktuelle?.san).toBe('e4')
  })
})

// Tests: eigene Partien gegen das Repertoire abgleichen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { gleicheAb } from '../src/analyse/repertoireAbgleich'
import { kartenAusLinie } from '../src/repertoire/karten'
import { spiel } from './hilfen'

const karten = kartenAusLinie(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'white')

describe('Abgleich mit dem Repertoire', () => {
  it('findet eine eigene Abweichung', () => {
    const { partien, abweichungen } = gleicheAb([spiel('a', 'e4 e5 Bc4 Nc6', 'white')], 'testerin', karten)
    expect(partien[0].befund).toBe('abweichung')
    expect(abweichungen[0]).toMatchObject({ gespielt: 'Bc4', anzahl: 1 })
    expect(abweichungen[0].karte.san).toBe('Nf3')
  })

  it('findet einen Gegnerzug ohne vorbereitete Antwort', () => {
    const { luecken } = gleicheAb([spiel('b', 'e4 c5 Nf3', 'white'), spiel('c', 'e4 c5 Nc3', 'white')], 'testerin', karten)
    expect(luecken).toHaveLength(1)
    expect(luecken[0]).toMatchObject({ gegnerzug: 'c5', anzahl: 2, linie: ['e4'] })
  })

  it('zählt Partien, die bis zum Ende des Repertoires sauber blieben', () => {
    const abgleich = gleicheAb([spiel('d', 'e4 e5 Nf3 Nc6 Bb5 a6', 'white')], 'testerin', karten)
    expect(abgleich.partien[0].befund).toBe('ende')
    expect(abgleich.sauber).toBe(1)
  })

  it('markiert Partien mit der Farbe ohne Repertoire als fremd', () => {
    const abgleich = gleicheAb([spiel('e', 'd4 d5', 'black')], 'testerin', karten)
    expect(abgleich.partien[0].befund).toBe('fremd')
    expect(abgleich.geprueft).toBe(0)
  })
})

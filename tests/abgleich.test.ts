// Tests: eigene Partien gegen das Repertoire abgleichen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { absichtSchluessel, gleicheAb } from '../src/analyse/repertoireAbgleich'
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

  it('zählt Abweichungen vor der Zuggrenze als andere Eröffnung', () => {
    // Bei Zug 2 abgewichen: ab Zug 2 ein Fehler, ab Zug 3 eine bewusste Wahl
    const partie = [spiel('f', 'e4 e5 Bc4 Nc6', 'white')]
    expect(gleicheAb(partie, 'testerin', karten, { abZug: 2 }).partien[0].befund).toBe('abweichung')
    const spaeter = gleicheAb(partie, 'testerin', karten, { abZug: 3 })
    expect(spaeter.partien[0]).toMatchObject({ befund: 'andere', grund: 'frueh', gespielt: 'Bc4' })
    expect(spaeter.abweichungen).toHaveLength(0)
    expect(spaeter.andere).toBe(1)
    expect(spaeter.geprueft).toBe(0)
  })

  it('der erste eigene Zug ist ab Zug 2 eine Wahl, kein Fehler', () => {
    const abgleich = gleicheAb([spiel('g', 'd4 d5', 'white')], 'testerin', karten, { abZug: 2 })
    expect(abgleich.partien[0]).toMatchObject({ befund: 'andere', grund: 'frueh' })
  })

  it('als Absicht markierte Abweichungen zählen nicht als Fehler', () => {
    const nf3 = karten.find((k) => k.san === 'Nf3')!
    const absicht = new Set([absichtSchluessel(nf3, 'Bc4')])
    const abgleich = gleicheAb([spiel('h', 'e4 e5 Bc4 Nc6', 'white'), spiel('i', 'e4 e5 Nc3', 'white')], 'testerin', karten, { absicht })
    expect(abgleich.partien.map((p) => p.befund)).toEqual(['andere', 'abweichung'])
    expect(abgleich.partien[0].grund).toBe('absicht')
    expect(abgleich.abweichungen).toHaveLength(1)
    expect(abgleich.abweichungen[0].gespielt).toBe('Nc3')
  })

  it('mehrere Repertoires in derselben Stellung: jeder ihrer Züge ist richtig', () => {
    const beide = [...kartenAusLinie(['e4', 'c5'], 'black'), ...kartenAusLinie(['e4', 'e6'], 'black')]
    const abgleich = gleicheAb([spiel('j', 'e4 e6 d4', 'black'), spiel('k', 'e4 c5 Nf3', 'black')], 'testerin', beide)
    expect(abgleich.abweichungen).toHaveLength(0)
  })

  it('markiert Partien mit der Farbe ohne Repertoire als fremd', () => {
    const abgleich = gleicheAb([spiel('e', 'd4 d5', 'black')], 'testerin', karten)
    expect(abgleich.partien[0].befund).toBe('fremd')
    expect(abgleich.geprueft).toBe(0)
  })
})

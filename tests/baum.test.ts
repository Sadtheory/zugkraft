// Tests: Repertoirebaum und Prüfung neuer Linien
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { baueBaum, findeKnoten, kartenImZweig, pruefeLinie, zugMitNummer } from '../src/repertoire/baum'
import { kartenAusLinie } from '../src/repertoire/karten'

const karten = [
  ...kartenAusLinie(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'white'),
  ...kartenAusLinie(['e4', 'c5', 'Nf3'], 'white'),
]

describe('Repertoirebaum', () => {
  it('verzweigt dort, wo der Gegner verschiedene Züge hat', () => {
    const wurzel = baueBaum(karten, 'white')
    const nachE4 = findeKnoten(wurzel, ['e4'])
    expect(nachE4?.kinder.map((k) => k.san).sort()).toEqual(['c5', 'e5'])
  })

  it('findet alle Karten in einem Zweig', () => {
    expect(kartenImZweig(karten, 'white', ['e4', 'c5']).map((k) => k.san)).toEqual(['Nf3'])
  })

  it('erkennt neue Züge und Widersprüche zum Repertoire', () => {
    expect(pruefeLinie(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], 'white', karten).konflikt).toMatchObject({
      index: 4,
      alt: 'Bb5',
      neu: 'Bc4',
    })
    expect(pruefeLinie(['d4', 'd5', 'c4'], 'white', karten).neueZuege).toBe(2)
  })

  it('schreibt Züge mit Nummer', () => {
    expect(zugMitNummer(['e4'])).toBe('1. e4')
    expect(zugMitNummer(['e4', 'c5'])).toBe('1... c5')
  })
})

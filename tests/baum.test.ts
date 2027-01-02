// Tests: Repertoirebaum und Prüfung neuer Linien
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { baueBaum, findeKnoten, kartenAbZug, kartenImZweig, pruefeLinie, zugMitNummer } from '../src/repertoire/baum'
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
    // 1. d4 widerspricht dem gespeicherten 1. e4, nur 2. c4 ist ein neuer Zug
    const anders = pruefeLinie(['d4', 'd5', 'c4'], 'white', karten)
    expect(anders.neueZuege).toBe(1)
    expect(anders.konflikt).toMatchObject({ index: 0, alt: 'e4', neu: 'd4' })
    expect(pruefeLinie(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'], 'white', karten)).toEqual({ neueZuege: 1 })
  })

  it('schreibt Züge mit Nummer', () => {
    expect(zugMitNummer(['e4'])).toBe('1. e4')
    expect(zugMitNummer(['e4', 'c5'])).toBe('1... c5')
  })
})

describe('kartenAbZug', () => {
  it('findet den Zug und seine Folgen auch über eine andere Zugfolge', () => {
    const liste = [
      ...kartenAusLinie(['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3'], 'white'),
      ...kartenAusLinie(['d4', 'd5', 'c4', 'c6', 'Nf3'], 'white'),
    ]
    const { konflikt } = pruefeLinie(['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'd5', 'cxd5'], 'white', liste)
    expect(konflikt?.alt).toBe('Bg5')
    expect(kartenAbZug(liste, 'white', konflikt!.stellung, 'Bg5').map((k) => k.san)).toEqual(['Bg5', 'e3'])
  })
})

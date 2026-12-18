// Tests: Lernkarten aus einer Linie und ihre Beschriftung
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { frageText, kartenAusLinie, linieText } from '../src/repertoire/karten'

describe('Karten aus einer Linie', () => {
  const linie = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']

  it('macht für Weiß eine Karte pro weißem Zug', () => {
    const karten = kartenAusLinie(linie, 'white')
    expect(karten.map((k) => k.san)).toEqual(['e4', 'Nf3', 'Bb5'])
    expect(karten[2].linie).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
  })

  it('macht für Schwarz eine Karte pro schwarzem Zug', () => {
    const karten = kartenAusLinie(linie, 'black')
    expect(karten.map((k) => k.san)).toEqual(['e5', 'Nc6'])
    expect(karten.every((k) => k.farbe === 'black')).toBe(true)
  })

  it('übernimmt den Eröffnungsnamen', () => {
    const karten = kartenAusLinie(linie, 'white', 'Ruy Lopez')
    expect(karten.every((k) => k.eroeffnung === 'Ruy Lopez')).toBe(true)
  })
})

describe('Beschriftung', () => {
  it('schreibt Linien mit Zugnummern', () => {
    expect(linieText(['e4', 'c5', 'Nf3'])).toBe('1. e4 c5 2. Nf3')
    expect(linieText([])).toBe('')
  })

  it('stellt die Frage mit Fragezeichen an der richtigen Stelle', () => {
    const [weiss1, weiss2] = kartenAusLinie(['e4', 'e5', 'Nf3'], 'white')
    expect(frageText(weiss1)).toBe('1. ?')
    expect(frageText(weiss2)).toBe('1. e4 e5 2. ?')
    const [schwarz] = kartenAusLinie(['e4', 'c5'], 'black')
    expect(frageText(schwarz)).toBe('1. e4 ?')
  })
})

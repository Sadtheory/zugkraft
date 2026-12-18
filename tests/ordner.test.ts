// Tests: Kartenordner nach Farbe, Eröffnung und Variante
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { kartenOrdner, type Ordner } from '../src/lernen/ordner'
import { kartenAusLinie } from '../src/repertoire/karten'

/** Der Baum als lesbare Liste "Farbe / Eröffnung / Variante (Anzahl)" */
function uebersicht(ordner: Ordner[]): string[] {
  return ordner.flatMap((f) =>
    f.unterordner.flatMap((e) => e.unterordner.map((v) => `${f.name} / ${e.name} / ${v.name} (${v.karten.length})`)),
  )
}

describe('Kartenordner', () => {
  it('teilt Lichess-Namen in Eröffnung und Variante', () => {
    const karten = kartenAusLinie(['e4', 'c5', 'Nf3', 'd6'], 'black', 'Sicilian Defense: Najdorf Variation')
    expect(uebersicht(kartenOrdner(karten))).toEqual(['Schwarz / Sicilian Defense / Najdorf Variation (2)'])
  })

  it('nennt eine Eröffnung ohne Variante "Hauptlinie"', () => {
    const karten = kartenAusLinie(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'white', 'Ruy Lopez')
    expect(uebersicht(kartenOrdner(karten))).toEqual(['Weiß / Ruy Lopez / Hauptlinie (3)'])
  })

  it('benennt Karten ohne Namen nach den Zügen ihrer ganzen Linie', () => {
    const karten = kartenAusLinie(['d4', 'Nf6', 'c4', 'e6'], 'black')
    expect(uebersicht(kartenOrdner(karten))).toEqual(['Schwarz / 1. d4 / 1... Nf6 2. c4 (2)'])
  })

  it('übernimmt den Namen einer Karte derselben Linie', () => {
    const benannt = kartenAusLinie(['e4', 'c5', 'Nf3', 'd6'], 'black', 'Sicilian Defense: Najdorf Variation')
    const ohne = kartenAusLinie(['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4'], 'black').slice(2)
    expect(uebersicht(kartenOrdner([...benannt, ...ohne]))).toEqual(['Schwarz / Sicilian Defense / Najdorf Variation (3)'])
  })

  it('ignoriert Namen wie "Repertoire von X"', () => {
    const karten = kartenAusLinie(['e4', 'e5'], 'black', 'Repertoire von DrNykterstein')
    expect(uebersicht(kartenOrdner(karten))).toEqual(['Schwarz / 1. e4 / 1... e5 (1)'])
  })

  it('zählt im Farbordner alle Karten, Weiß zuerst', () => {
    const karten = [...kartenAusLinie(['e4', 'c5'], 'black'), ...kartenAusLinie(['d4', 'd5', 'c4'], 'white')]
    const ordner = kartenOrdner(karten)
    expect(ordner.map((o) => `${o.name} ${o.karten.length}`)).toEqual(['Weiß 2', 'Schwarz 1'])
  })
})

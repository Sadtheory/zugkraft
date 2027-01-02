// Tests: PGN mit Varianten und Kommentaren einlesen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { anzahlLinien, kartenAusPartie, lesePgn } from '../src/repertoire/pgn'

const pgn = `[Event "Test"]

1. e4 {Der Königsbauer} e5 (1... c5 2. Nf3) 2. Nf3 Nc6 *`

describe('PGN-Import', () => {
  it('liest Hauptlinie und Varianten', () => {
    const [partie] = lesePgn(pgn)
    expect(anzahlLinien(partie.wurzel)).toBe(2)
  })

  it('macht für Weiß Karten aus beiden Linien und übernimmt Kommentare', () => {
    const [partie] = lesePgn(pgn)
    const { karten } = kartenAusPartie(partie, 'white')
    expect(karten.map((k) => [...k.linie, k.san].join(' ')).sort()).toEqual(['e4', 'e4 c5 Nf3', 'e4 e5 Nf3'])
    expect(karten.find((k) => k.san === 'e4')?.kommentar).toContain('Königsbauer')
  })

  it('meldet für Schwarz zwei eigene Züge in derselben Stellung', () => {
    const [partie] = lesePgn(pgn)
    const { karten, mehrdeutig } = kartenAusPartie(partie, 'black')
    expect(karten.map((k) => k.san)).toEqual(['e5', 'Nc6'])
    expect(mehrdeutig).toEqual([{ linie: ['e4'], genommen: 'e5', verworfen: 'c5' }])
  })

  it('liest mehrere Partien aus einer Datei', () => {
    expect(lesePgn(`${pgn}\n\n[Event "Zwei"]\n\n1. d4 d5 *`)).toHaveLength(2)
  })
})

describe('Anmerkungen und unlesbare Züge', () => {
  const linien = (text: string) =>
    lesePgn(text).map((p) => kartenAusPartie(p, 'white').karten.map((k) => [...k.linie, k.san].join(' ')))

  it('beendet die Partie nicht bei einem Ergebnis in einer Variante', () => {
    expect(linien('1. e4 e5 (1... c5 2. Nf3 (2. Nc3 *) d6 1-0) 2. Nf3 Nc6 3. Bb5 1-0')).toEqual([
      expect.arrayContaining(['e4', 'e4 e5 Nf3', 'e4 e5 Nf3 Nc6 Bb5', 'e4 c5 Nf3']),
    ])
  })
  it('trennt Partien auch nach einer vergessenen Klammer', () => {
    expect(lesePgn('[Event "A"]\n\n1. e4 (1. d4 d5 *\n\n[Event "B"]\n\n1. c4 *\n\n[Event "C"]\n\n1. g3 *')).toHaveLength(3)
  })
  it('behält Varianten zu einem unlesbaren Zug', () => {
    const [partie] = lesePgn('1. e4 e5 2. Ke4 (2. Nf3 Nc6 3. Bb5) (2. Nc3) 2... Nc6 (2... d6) *')
    expect(partie.fehler).toHaveLength(1)
    const karten = kartenAusPartie(partie, 'white').karten.map((k) => [...k.linie, k.san].join(' '))
    expect(karten).toContain('e4 e5 Nf3 Nc6 Bb5')
    // Die Stellung nach Ke4 gibt es nicht, 2... d6 hängt also nirgends
    expect(karten).toHaveLength(3)
    expect(partie.wurzel.kinder[0].kinder[0].kinder.map((k) => k.san)).toEqual(['Nf3', 'Nc3'])
  })
  it('übergeht Bewertungszeichen', () => {
    const [partie] = lesePgn('1. e4 e5 = 2. Nf3 += Nc6 N 3. Bb5+- a6 ± 4. Ba4 +/- Nf6! 5 . O-O $14 -+ Be7 1/2-1/2')
    expect(partie.fehler).toEqual([])
    expect(kartenAusPartie(partie, 'white').karten).toHaveLength(5)
  })
  it('liest en passant, Umwandlung und Schach mit Anhang', () => {
    const [partie] = lesePgn('1. e4 a6 2. e5 d5 3. exd6e.p. a5 4. dxc7 a4 5. cxb8=Q+- a3 *')
    expect(partie.fehler).toEqual([])
    const [schach] = lesePgn('1. e4 f6 2. d4 g5 3. Qh5+- *')
    expect(schach.fehler).toEqual([])
  })
})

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

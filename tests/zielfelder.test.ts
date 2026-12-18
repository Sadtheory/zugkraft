// Tests: Zielfelder für den Hinweis im Training
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { zielfelder } from '../src/board/zielfelder'

const fenNach = (zuege: string[]) => {
  const brett = new Chess()
  zuege.forEach((z) => brett.move(z))
  return brett.fen()
}

describe('Zielfelder für den Hinweis', () => {
  it('zeigt nur das Feld, auf dem die Figur landet', () => {
    expect(zielfelder(fenNach(['e4', 'e5']), 'Nf3')).toEqual(['f3'])
  })

  it('markiert bei der kurzen Rochade die Felder von König und Turm', () => {
    const fen = fenNach(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'])
    expect(zielfelder(fen, 'O-O')).toEqual(['g1', 'f1'])
  })

  it('markiert bei der langen Rochade von Schwarz c8 und d8', () => {
    const fen = fenNach(['d4', 'd5', 'c4', 'Nc6', 'Nc3', 'Bf5', 'Nf3', 'Qd7', 'e3'])
    expect(zielfelder(fen, 'O-O-O')).toEqual(['c8', 'd8'])
  })

  it('liefert nichts für einen Zug, der nicht geht', () => {
    expect(zielfelder(fenNach([]), 'Ke2')).toEqual([])
  })
})

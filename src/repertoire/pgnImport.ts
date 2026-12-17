// PGN in Repertoirezüge übersetzen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { Chess } from 'chess.js'
import { kurzeFen, type Farbe, type RepertoireZug } from './typen'

/**
 * Liest die Hauptvariante einer PGN-Partie ein und macht daraus Repertoirezüge.
 * Züge der gewählten Farbe werden als eigene Züge markiert und später abgefragt.
 *
 * Für den Import mit allen Varianten und Kommentaren dient `lesePgn` in pgn.ts.
 */
export function hauptvarianteAlsRepertoire(pgn: string, farbe: Farbe): RepertoireZug[] {
  const partie = new Chess()
  partie.loadPgn(pgn)

  const eigeneFarbe = farbe === 'white' ? 'w' : 'b'
  return partie.history({ verbose: true }).map((zug) => ({
    stellung: kurzeFen(zug.before),
    san: zug.san,
    eigenerZug: zug.color === eigeneFarbe,
  }))
}

/**
 * Teilt einen PGN-Text mit mehreren Partien (etwa einen Studienexport)
 * an den Leerzeilen vor einem neuen "[Event"-Tag auf.
 */
export function teilePgn(text: string): string[] {
  return text
    .split(/\r?\n\r?\n(?=\[Event )/)
    .map((teil) => teil.trim())
    .filter((teil) => teil.length > 0)
}

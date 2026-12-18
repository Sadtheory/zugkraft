// Zielfelder eines Zugs für den Hinweis im Training
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { Chess, type Square } from 'chess.js'

/**
 * Felder, auf denen die Figuren eines Zugs landen. Meist eins, bei einer Rochade
 * zwei: das Zielfeld des Königs und das des Turms. Das Startfeld bleibt verborgen,
 * damit der Hinweis nicht die ganze Lösung verrät.
 */
export function zielfelder(fen: string, san: string): Square[] {
  const brett = new Chess(fen)
  const zug = brett.moves({ verbose: true }).find((z) => z.san === san)
  if (!zug) return []
  const reihe = zug.to[1]
  if (zug.flags.includes('k')) return [zug.to, `f${reihe}` as Square]
  if (zug.flags.includes('q')) return [zug.to, `d${reihe}` as Square]
  return [zug.to]
}

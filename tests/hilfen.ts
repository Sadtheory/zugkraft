// Gemeinsame Bausteine für die Tests
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import type { LichessPartie } from '../src/lichess/api'

/** Baut eine Lichess-Partie für Tests, `ich` spielt die angegebene Farbe */
export function spiel(
  id: string,
  zuege: string,
  farbe: 'white' | 'black',
  sieger?: 'white' | 'black',
  ich = 'testerin',
): LichessPartie {
  const gegner = { user: { id: 'gegner', name: 'Gegner' } }
  const selbst = { user: { id: ich, name: 'Testerin' } }
  return {
    id,
    variant: 'standard',
    speed: 'blitz',
    status: 'mate',
    createdAt: Date.UTC(2026, 0, 1),
    winner: sieger,
    moves: zuege,
    players: farbe === 'white' ? { white: selbst, black: gegner } : { white: gegner, black: selbst },
  }
}

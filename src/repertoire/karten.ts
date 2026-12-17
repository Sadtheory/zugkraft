// Lernkarten aus einer gespielten Linie oder aus einer Abweichung in der Analyse bauen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { Chess } from 'chess.js'
import { neueKarte } from '../srs/scheduler'
import { kurzeFen, type Farbe, type Lernkarte } from './typen'

/**
 * Macht aus einer Linie (Züge in SAN ab der Grundstellung) je eine Karte für
 * jeden Zug der gewählten Farbe. So wird eine gespielte Linie zum Repertoire.
 */
export function kartenAusLinie(linie: string[], farbe: Farbe, eroeffnung?: string): Lernkarte[] {
  const brett = new Chess()
  const karten: Lernkarte[] = []
  const eigene = farbe === 'white' ? 'w' : 'b'
  linie.forEach((san, i) => {
    if (brett.turn() === eigene) {
      karten.push(
        neueKarte({ farbe, stellung: kurzeFen(brett.fen()), san, linie: linie.slice(0, i), quelle: 'brett', eroeffnung }),
      )
    }
    brett.move(san)
  })
  return karten
}

/** Macht aus einer eigenen Abweichung eine Karte, die den Theoriezug abfragt */
export function karteAusAbweichung(
  linie: string[],
  theoriezug: string,
  farbe: Farbe,
  eroeffnung?: string,
): Lernkarte {
  const brett = new Chess()
  linie.forEach((san) => brett.move(san))
  return neueKarte({ farbe, stellung: kurzeFen(brett.fen()), san: theoriezug, linie, quelle: 'analyse', eroeffnung })
}

/** Schreibt eine Linie lesbar, etwa "1. e4 c5 2. Nf3" */
export function linieText(linie: string[], bis = linie.length): string {
  return linie
    .slice(0, bis)
    .map((san, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san))
    .join(' ')
}

/** Die Frage einer Karte als Text, etwa "1. e4 c5 2. ?" oder "1. e4 ?" */
export function frageText(karte: Lernkarte): string {
  const n = karte.linie.length
  // Ist Weiß am Zug, beginnt eine neue Zugnummer, sonst folgt die Antwort von Schwarz direkt
  const frage = n % 2 === 0 ? `${n / 2 + 1}. ?` : '?'
  return [linieText(karte.linie), frage].filter(Boolean).join(' ')
}

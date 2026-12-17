// Prüft Lichess-Partien Zug für Zug gegen die Meistertheorie
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { Chess } from 'chess.js'
import type { LichessPartie } from '../lichess/api'
import type { Farbe } from '../repertoire/typen'
import { stellungIstTheorie, theorieFuer, zugIstTheorie } from './theorie'

/** Höchstens so viele Halbzüge pro Partie prüfen, Eröffnungen sind selten länger */
const MAX_HALBZUEGE = 30

/** Stelle, an der eine Partie die Theorie verlassen hat */
export interface Abweichung {
  /** Index des Halbzugs, 0 ist der erste Zug von Weiß */
  halbzug: number
  /** wer den Zug außerhalb der Theorie gespielt hat */
  wer: 'ich' | 'gegner'
  /** volle FEN der Stellung vor dem Zug */
  fen: string
  /** Züge in SAN von der Grundstellung bis zu dieser Stellung, für Lernkarten */
  linie: string[]
  gespielt: string
  /** die häufigsten Theoriezüge in dieser Stellung */
  theorie: string[]
}

export interface PartieErgebnis {
  id: string
  farbe: Farbe
  /** Eröffnungsfamilie, etwa "Sicilian Defense" */
  eroeffnung: string
  /** voller Name samt Variante, wie Lichess ihn liefert */
  variante: string
  /** so viele Halbzüge lang war die Partie Theorie */
  theorieHalbzuege: number
  /** gesetzt, wenn ein Spieler mit einem Zug die Theorie verlassen hat */
  abweichung?: Abweichung
  /** Punkte aus eigener Sicht: 1, 0.5 oder 0 */
  punkte: number
}

export interface Fortschritt {
  partie: number
  partienGesamt: number
}

/** Nur normale Schachpartien ab der Grundstellung, die wirklich gespielt wurden */
export function partieIstAuswertbar(p: LichessPartie): boolean {
  return p.variant === 'standard' && !p.initialFen && !['aborted', 'noStart', 'created', 'started'].includes(p.status)
}

function eigeneFarbe(p: LichessPartie, benutzerId: string): Farbe | null {
  if (p.players.white.user?.id === benutzerId) return 'white'
  if (p.players.black.user?.id === benutzerId) return 'black'
  return null
}

function punkte(p: LichessPartie, farbe: Farbe): number {
  if (!p.winner) return 0.5
  return p.winner === farbe ? 1 : 0
}

/** Wertet eine einzelne Partie gegen die Meistertheorie aus */
export async function analysierePartie(
  p: LichessPartie,
  benutzerId: string,
  token: string,
): Promise<PartieErgebnis | null> {
  const farbe = eigeneFarbe(p, benutzerId.toLowerCase())
  if (!farbe) return null

  const zuege = p.moves.split(' ').filter(Boolean)
  const brett = new Chess()
  const variante = p.opening?.name ?? 'Unbekannte Eröffnung'
  const ergebnis: PartieErgebnis = {
    id: p.id,
    farbe,
    eroeffnung: variante.split(':')[0].trim(),
    variante,
    theorieHalbzuege: 0,
    punkte: punkte(p, farbe),
  }

  for (let i = 0; i < Math.min(zuege.length, MAX_HALBZUEGE); i++) {
    const fen = brett.fen()
    const theorie = await theorieFuer(fen, token)

    // Die Stellung selbst ist schon keine Theorie mehr, die Theorie ist einfach zu Ende
    if (!stellungIstTheorie(theorie)) break

    const san = zuege[i]
    if (!zugIstTheorie(theorie, san)) {
      const amZug: Farbe = brett.turn() === 'w' ? 'white' : 'black'
      ergebnis.abweichung = {
        halbzug: i,
        wer: amZug === farbe ? 'ich' : 'gegner',
        fen,
        linie: zuege.slice(0, i),
        gespielt: san,
        theorie: theorie.zuege.slice(0, 3).map((z) => z.san),
      }
      break
    }

    brett.move(san)
    ergebnis.theorieHalbzuege = i + 1
  }

  return ergebnis
}

/** Wertet mehrere Partien nacheinander aus und meldet den Fortschritt */
export async function analysierePartien(
  liste: LichessPartie[],
  benutzerId: string,
  token: string,
  beiFortschritt?: (f: Fortschritt) => void,
): Promise<PartieErgebnis[]> {
  const auswertbar = liste.filter(partieIstAuswertbar)
  const ergebnisse: PartieErgebnis[] = []
  for (const [index, partie] of auswertbar.entries()) {
    beiFortschritt?.({ partie: index + 1, partienGesamt: auswertbar.length })
    const e = await analysierePartie(partie, benutzerId, token)
    if (e) ergebnisse.push(e)
  }
  return ergebnisse
}

/** Schreibt einen Halbzug als Zugnummer, etwa "7." für Weiß oder "7..." für Schwarz */
export function zugnummer(halbzug: number): string {
  const nummer = Math.floor(halbzug / 2) + 1
  return halbzug % 2 === 0 ? `${nummer}.` : `${nummer}...`
}

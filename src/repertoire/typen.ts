// Datenmodell für Repertoire und Lernkarten
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import type { Card } from 'ts-fsrs'

/** Farbe, für die ein Repertoire gilt */
export type Farbe = 'white' | 'black'

/**
 * Ein Zug im Repertoire.
 * Die Stellung wird über eine gekürzte FEN identifiziert (ohne Zugzähler),
 * damit Zugumstellungen auf dieselbe Stellung zusammenfallen.
 */
export interface RepertoireZug {
  /** gekürzte FEN der Stellung vor dem Zug */
  stellung: string
  /** Zug in SAN, zum Beispiel "Nf3" */
  san: string
  /** true, wenn es ein eigener Zug ist, der abgefragt wird */
  eigenerZug: boolean
  /** optionaler Kommentar, etwa aus einer Lichess-Studie */
  kommentar?: string
}

/** Ein Repertoire für eine Farbe */
export interface Repertoire {
  id: string
  name: string
  farbe: Farbe
  zuege: RepertoireZug[]
}

/** Woher eine Lernkarte stammt */
export type Kartenquelle = 'brett' | 'analyse' | 'pgn'

/**
 * Eine Lernkarte fragt genau einen eigenen Zug in einer Stellung ab.
 * Die Linie vom Start bis zur Stellung wird im Training vorgespielt.
 * Der FSRS-Zustand steckt in `fsrs`.
 */
export interface Lernkarte {
  /** Schlüssel aus Farbe, Stellung und Zug */
  id: string
  /** vorerst ein Repertoire pro Farbe, die ID ist die Farbe selbst */
  repertoireId: string
  /** mit dieser Farbe spielt man die Karte */
  farbe: Farbe
  /** gekürzte FEN der abgefragten Stellung */
  stellung: string
  /** richtiger Zug in SAN */
  san: string
  /** Züge in SAN von der Grundstellung bis zur abgefragten Stellung */
  linie: string[]
  quelle: Kartenquelle
  /** Eröffnungsname, falls bekannt */
  eroeffnung?: string
  /** Erklärung zum Zug, etwa ein Kommentar aus einer Lichess-Studie */
  kommentar?: string
  fsrs: Card
}

/** Kürzt eine FEN auf Brett, Zugrecht, Rochaderechte und En-passant-Feld */
export function kurzeFen(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

/** Baut den eindeutigen Schlüssel einer Lernkarte */
export function kartenId(repertoireId: string, stellung: string, san: string): string {
  return `${repertoireId}|${stellung}|${san}`
}

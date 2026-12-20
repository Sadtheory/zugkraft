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

/** Ein Ordner in der Bibliothek, etwa "Weiß 1. e4" oder "Experimente" */
export interface Mappe {
  id: string
  name: string
  /** gesetzt bei den festen Ordnern "Weiß" und "Schwarz", die es immer gibt */
  farbe?: Farbe
}

/**
 * Ein Kapitel teilt ein Repertoire auf, etwa "gegen Sizilianisch".
 * Es beginnt bei einer Stellung: Alle Karten, deren Linie mit `linie` beginnt, gehören dazu.
 */
export interface Kapitel {
  id: string
  name: string
  /** Züge in SAN ab der Grundstellung bis zum Beginn des Kapitels */
  linie: string[]
}

/**
 * Ein Repertoire bündelt Karten einer Farbe, etwa ein ganzes 1. e4-Repertoire oder
 * ein kleines Experiment wie die London. Karten sind gemeinsam: Dieselbe Stellung
 * hat genau eine Karte, auch wenn sie in mehreren Repertoires steht.
 */
export interface Repertoire {
  id: string
  name: string
  farbe: Farbe
  /** Ordner, in dem das Repertoire liegt, null für die oberste Ebene */
  mappeId: string | null
  /** IDs der Lernkarten, die zu diesem Repertoire gehören */
  kartenIds: string[]
  kapitel: Kapitel[]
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
  /** stammt aus der Zeit mit einem Repertoire pro Farbe und ist immer die Farbe. Welche
   * Repertoires die Karte enthalten, steht in `Repertoire.kartenIds`. */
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

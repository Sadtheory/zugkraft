// Repertoire als Zugbaum: aus den Lernkarten einer Farbe gebaut
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Jede Lernkarte steht für einen eigenen Zug samt der Linie dorthin. Legt man alle
// Linien übereinander, entsteht ein Baum aus eigenen Zügen und Gegnerzügen.

import { Chess } from 'chess.js'
import { kurzeFen, type Farbe, type Lernkarte } from './typen'

export interface Knoten {
  /** Zug in SAN, leer bei der Wurzel */
  san: string
  /** alle Züge von der Grundstellung bis einschließlich dieses Zugs */
  pfad: string[]
  /** true, wenn es ein Zug der eigenen Farbe ist */
  eigener: boolean
  /** die Lernkarte zu diesem Zug, falls es ein eigener Zug ist */
  karte?: Lernkarte
  kinder: Knoten[]
  /** Anzahl der Karten in diesem Zweig, einschließlich dieses Knotens */
  karten: number
}

/** Halbzug-Index i gehört zu Weiß, wenn er gerade ist */
function farbeVonHalbzug(i: number): Farbe {
  return i % 2 === 0 ? 'white' : 'black'
}

/** Baut den Baum für eine Farbe. Kinder sind nach Größe ihres Zweigs sortiert. */
export function baueBaum(karten: Lernkarte[], farbe: Farbe): Knoten {
  const wurzel: Knoten = { san: '', pfad: [], eigener: false, kinder: [], karten: 0 }
  for (const karte of karten.filter((k) => k.farbe === farbe)) {
    const voll = [...karte.linie, karte.san]
    let knoten = wurzel
    voll.forEach((san, i) => {
      let kind = knoten.kinder.find((k) => k.san === san)
      if (!kind) {
        kind = { san, pfad: voll.slice(0, i + 1), eigener: farbeVonHalbzug(i) === farbe, kinder: [], karten: 0 }
        knoten.kinder.push(kind)
      }
      knoten = kind
    })
    knoten.karte = karte
  }
  zaehleUndSortiere(wurzel)
  return wurzel
}

/** Ein Baum aus einer einzigen Linie, etwa der Weg zu einer Abweichung */
export function baumAusLinie(zuege: string[], farbe: Farbe): Knoten {
  const wurzel: Knoten = { san: '', pfad: [], eigener: false, kinder: [], karten: 0 }
  let knoten = wurzel
  zuege.forEach((san, i) => {
    const kind: Knoten = { san, pfad: zuege.slice(0, i + 1), eigener: farbeVonHalbzug(i) === farbe, kinder: [], karten: 0 }
    knoten.kinder.push(kind)
    knoten = kind
  })
  return wurzel
}

function zaehleUndSortiere(knoten: Knoten): number {
  knoten.karten = (knoten.karte ? 1 : 0) + knoten.kinder.reduce((summe, k) => summe + zaehleUndSortiere(k), 0)
  knoten.kinder.sort((a, b) => b.karten - a.karten)
  return knoten.karten
}

/** Findet den Knoten zu einem Pfad, falls er im Baum liegt */
export function findeKnoten(wurzel: Knoten, pfad: string[]): Knoten | undefined {
  let knoten: Knoten | undefined = wurzel
  for (const san of pfad) {
    knoten = knoten?.kinder.find((k) => k.san === san)
    if (!knoten) return undefined
  }
  return knoten
}

/** Anzahl der Linien, also der Blätter im Baum */
export function anzahlLinien(knoten: Knoten): number {
  return knoten.kinder.length ? knoten.kinder.reduce((s, k) => s + anzahlLinien(k), 0) : knoten.pfad.length ? 1 : 0
}

/** Längste Linie in ganzen Zügen */
export function tiefe(knoten: Knoten): number {
  const halbzuege = (k: Knoten): number => (k.kinder.length ? Math.max(...k.kinder.map(halbzuege)) : k.pfad.length)
  return Math.ceil(halbzuege(knoten) / 2)
}

/** Ein eigener Zug, der von der Kartei abweicht */
export interface Konflikt {
  /** Halbzug-Index in der Linie */
  index: number
  stellung: string
  /** Zug laut Repertoire */
  alt: string
  /** Zug in der gespielten Linie */
  neu: string
}

export interface LinienPruefung {
  /** eigene Züge der Linie, die noch keine Karte haben */
  neueZuege: number
  /** erster eigener Zug, der dem Repertoire widerspricht */
  konflikt?: Konflikt
}

/** Vergleicht eine gespielte Linie mit dem Repertoire einer Farbe */
export function pruefeLinie(linie: string[], farbe: Farbe, karten: Lernkarte[]): LinienPruefung {
  const nachStellung = new Map(karten.filter((k) => k.farbe === farbe).map((k) => [k.stellung, k]))
  const brett = new Chess()
  const ergebnis: LinienPruefung = { neueZuege: 0 }
  linie.forEach((san, i) => {
    if (farbeVonHalbzug(i) === farbe) {
      const stellung = kurzeFen(brett.fen())
      const karte = nachStellung.get(stellung)
      if (!karte) ergebnis.neueZuege++
      else if (karte.san !== san && !ergebnis.konflikt) ergebnis.konflikt = { index: i, stellung, alt: karte.san, neu: san }
    }
    brett.move(san)
  })
  return ergebnis
}

/** Beginnt `voll` mit `praefix`? */
function beginntMit(voll: string[], praefix: string[]): boolean {
  return praefix.length <= voll.length && praefix.every((san, i) => voll[i] === san)
}

/**
 * Alle Karten einer Farbe in dem Zweig, der mit `pfad` beginnt.
 * Dazu zählt die Karte für den letzten Zug des Pfads selbst, falls es ein eigener ist.
 */
export function kartenImZweig(karten: Lernkarte[], farbe: Farbe, pfad: string[]): Lernkarte[] {
  return karten.filter((k) => k.farbe === farbe && beginntMit([...k.linie, k.san], pfad))
}

/**
 * Die Karte für `san` in einer Stellung und alle Karten, deren Linie durch diesen Zug
 * führt. Anders als bei `kartenImZweig` zählt die Stellung und nicht die Zugfolge,
 * denn eine Karte kann über eine Zugumstellung gespeichert sein.
 */
export function kartenAbZug(karten: Lernkarte[], farbe: Farbe, stellung: string, san: string): Lernkarte[] {
  return karten.filter((k) => {
    if (k.farbe !== farbe) return false
    if (k.stellung === stellung) return k.san === san
    if (!k.linie.includes(san)) return false
    const brett = new Chess()
    for (const zug of k.linie) {
      if (zug === san && kurzeFen(brett.fen()) === stellung) return true
      brett.move(zug)
    }
    return false
  })
}

/** Schreibt einen Zug mit Zugnummer, etwa "3. Nf3" oder "3... d6" */
export function zugMitNummer(pfad: string[]): string {
  const i = pfad.length - 1
  const nummer = Math.floor(i / 2) + 1
  return i % 2 === 0 ? `${nummer}. ${pfad[i]}` : `${nummer}... ${pfad[i]}`
}

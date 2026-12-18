// Ablauf einer Trainingsrunde: fällige Karten nacheinander abfragen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { bewerte, faelligeKarten } from '../srs/scheduler'
import type { Lernkarte } from '../repertoire/typen'

/** Ergebnis einer einzelnen Abfrage */
export interface Antwort {
  karte: Lernkarte
  gespielt: string
  richtig: boolean
}

/**
 * Bündelt Karten nach Varianten: erst nach Farbe, dann Zug für Zug nach der Linie.
 * So folgen Karten einer Variante direkt aufeinander, jede ein Stück tiefer als die
 * vorige, und das Brett muss nur den neuen Zug vorspielen.
 */
export function nachVarianten(karten: Lernkarte[]): Lernkarte[] {
  const weg = (k: Lernkarte) => [...k.linie, k.san]
  return [...karten].sort((a, b) => {
    if (a.farbe !== b.farbe) return a.farbe === 'white' ? -1 : 1
    const x = weg(a)
    const y = weg(b)
    for (let i = 0; i < Math.min(x.length, y.length); i++) {
      if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1
    }
    // Die kürzere Linie ist der Anfang der längeren und kommt zuerst
    return x.length - y.length
  })
}

/**
 * Eine Trainingssitzung hält die fälligen Karten und bewertet Antworten.
 * Falsch beantwortete Karten kommen am Ende der Runde noch einmal dran.
 */
export class Sitzung {
  private warteschlange: Lernkarte[]
  readonly verlauf: Antwort[] = []

  /** Mit `alle` kommen alle Karten dran, auch die noch nicht fälligen, etwa zur Vorbereitung */
  constructor(karten: Lernkarte[], jetzt = new Date(), alle = false) {
    this.warteschlange = nachVarianten(alle ? karten : faelligeKarten(karten, jetzt))
  }

  get aktuelle(): Lernkarte | undefined {
    return this.warteschlange[0]
  }

  get offen(): number {
    return this.warteschlange.length
  }

  get richtig(): number {
    return this.verlauf.filter((a) => a.richtig).length
  }

  get falsch(): number {
    return this.verlauf.filter((a) => !a.richtig).length
  }

  /** Prüft den gespielten Zug, bewertet die Karte und geht zur nächsten */
  antworte(gespieltSan: string, gezoegert = false): Lernkarte | undefined {
    const karte = this.warteschlange.shift()
    if (!karte) return undefined

    const richtig = gespieltSan === karte.san
    this.verlauf.push({ karte, gespielt: gespieltSan, richtig })
    const neu = bewerte(karte, richtig, gezoegert)

    // Falsch beantwortete Karten kommen am Ende der Runde noch einmal
    if (!richtig) this.warteschlange.push(neu)
    return neu
  }
}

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
 * Eine Trainingssitzung hält die fälligen Karten und bewertet Antworten.
 * Falsch beantwortete Karten kommen am Ende der Runde noch einmal dran.
 */
export class Sitzung {
  private warteschlange: Lernkarte[]
  readonly verlauf: Antwort[] = []

  constructor(karten: Lernkarte[], jetzt = new Date()) {
    this.warteschlange = faelligeKarten(karten, jetzt)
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

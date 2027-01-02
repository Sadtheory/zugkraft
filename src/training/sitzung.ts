// Ablauf einer Trainingsrunde: fällige Karten nacheinander abfragen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { bewerte, faelligeKarten, istNeu, zuletztGeuebt } from '../srs/scheduler'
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
  /** neue Karten, deren Zug in dieser Runde schon gezeigt wurde */
  private vorgestellt = new Set<string>()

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

  /**
   * Soll die aktuelle Karte erst gezeigt werden? Das gilt für neue Karten, die man noch
   * nie gesehen hat. Raten wäre sinnlos, und ein Fehler würde den Lernplan verderben.
   */
  get zeigen(): boolean {
    const karte = this.aktuelle
    return !!karte && istNeu(karte) && !this.vorgestellt.has(karte.id)
  }

  /**
   * Der Zug der aktuellen Karte wurde gezeigt und nachgespielt. Abgefragt wird sie
   * am Ende der Runde, ohne dass das Nachspielen bewertet wird.
   */
  vorstellen(): void {
    const karte = this.warteschlange.shift()
    if (!karte) return
    this.vorgestellt.add(karte.id)
    this.warteschlange.push(karte)
  }

  /** gezeigte neue Karten, sie zählen im Fortschritt als eigener Schritt */
  get gezeigt(): number {
    return this.vorgestellt.size
  }

  /** neue Karten in der Warteschlange, die noch gezeigt werden müssen */
  get nochZuZeigen(): number {
    return this.warteschlange.filter((k) => istNeu(k) && !this.vorgestellt.has(k.id)).length
  }

  get richtig(): number {
    return this.verlauf.filter((a) => a.richtig).length
  }

  get falsch(): number {
    return this.verlauf.filter((a) => !a.richtig).length
  }

  /**
   * Prüft den gespielten Zug, bewertet die Karte und geht zur nächsten. `gespeichert` ist
   * die Karte aus der Kartei. Wurde sie seit Beginn der Runde geübt, etwa in einem
   * anderen Tab, zählt ihr Lernstand.
   */
  antworte(gespieltSan: string, gezoegert = false, gespeichert?: Lernkarte): Lernkarte | undefined {
    let karte = this.warteschlange.shift()
    if (!karte) return undefined
    if (gespeichert?.id === karte.id && zuletztGeuebt(gespeichert) > zuletztGeuebt(karte)) karte = gespeichert

    const richtig = gespieltSan === karte.san
    this.verlauf.push({ karte, gespielt: gespieltSan, richtig })
    const neu = bewerte(karte, richtig, gezoegert)

    // Falsch beantwortete Karten kommen am Ende der Runde noch einmal
    if (!richtig) this.warteschlange.push(neu)
    return neu
  }
}

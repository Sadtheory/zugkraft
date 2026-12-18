// Reaktive Kartei: alle Lernkarten im Arbeitsspeicher, gespiegelt in IndexedDB
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import type { Lernkarte } from '../repertoire/typen'
import { faelligeKarten, istNeu } from '../srs/scheduler'
import { alleKarten, karteLoeschen, kartenLoeschen, kartenSpeichern } from '../speicher/db'

export interface Hinzugefuegt {
  neu: number
  vorhanden: number
}

export interface Importergebnis {
  neu: number
  aktualisiert: number
  unveraendert: number
  /** gleiche Stellung, aber ein anderer Zug als in der Kartei */
  abweichend: number
}

/** Zeitpunkt der letzten Wiederholung, 0 für nie geübte Karten */
function zuletztGeuebt(karte: Lernkarte): number {
  return karte.fsrs.last_review ? new Date(karte.fsrs.last_review).getTime() : 0
}

class Kartei {
  // raw: die Liste wird immer als Ganzes ersetzt. So bleiben die Karten einfache
  // Objekte und lassen sich ohne Umweg in IndexedDB speichern.
  karten = $state.raw<Lernkarte[]>([])
  geladen = $state(false)
  /** wird jede Minute erneuert, damit "fällig" ohne Neuladen stimmt */
  jetzt = $state(new Date())

  faellig = $derived(faelligeKarten(this.karten, this.jetzt))
  neu = $derived(this.karten.filter(istNeu).length)

  constructor() {
    setInterval(() => (this.jetzt = new Date()), 60_000)
  }

  async laden(): Promise<void> {
    this.karten = await alleKarten()
    this.geladen = true
  }

  /**
   * Fügt Karten hinzu. Gibt es dieselbe Karte (Farbe, Stellung und Zug) schon, bleibt
   * die alte samt Lernstand erhalten. Verschiedene Züge in derselben Stellung dürfen
   * nebeneinander stehen, etwa 1. e4 im einen und 1. d4 im anderen Repertoire. Dass ein
   * Repertoire in jeder Stellung nur einen eigenen Zug hat, regelt die Bibliothek.
   */
  async hinzufuegen(neue: Lernkarte[]): Promise<Hinzugefuegt> {
    // Einfache Kopie, falls Karten aus einem reaktiven Zustand kommen (Proxys sind nicht speicherbar)
    neue = $state.snapshot(neue) as Lernkarte[]
    const belegt = new Set(this.karten.map((k) => k.id))
    const aufnehmen: Lernkarte[] = []
    for (const karte of neue) {
      const schluessel = karte.id
      if (belegt.has(schluessel)) continue
      belegt.add(schluessel)
      aufnehmen.push(karte)
    }
    if (aufnehmen.length) {
      await kartenSpeichern(aufnehmen)
      this.karten = [...this.karten, ...aufnehmen]
      // Neue Karten sind ab jetzt fällig, also die Uhr sofort nachstellen
      this.jetzt = new Date()
    }
    return { neu: aufnehmen.length, vorhanden: neue.length - aufnehmen.length }
  }

  /** Speichert eine bewertete Karte */
  async aktualisieren(karte: Lernkarte): Promise<void> {
    await kartenSpeichern([karte])
    this.karten = this.karten.map((k) => (k.id === karte.id ? karte : k))
    this.jetzt = new Date()
  }

  async entfernen(id: string): Promise<void> {
    await karteLoeschen(id)
    this.karten = this.karten.filter((k) => k.id !== id)
  }

  /** Entfernt mehrere Karten auf einmal, etwa einen ganzen Zweig im Repertoire */
  async entfernenMehrere(ids: string[]): Promise<void> {
    if (!ids.length) return
    await kartenLoeschen(ids)
    const weg = new Set(ids)
    this.karten = this.karten.filter((k) => !weg.has(k.id))
  }

  /**
   * Führt importierte Karten mit der Kartei zusammen:
   * - neue Karte: wird aufgenommen
   * - gleiche Karte: der Lernstand mit der jüngeren letzten Wiederholung gewinnt
   * Eine Karte mit anderem Zug in derselben Stellung ist eine eigene Karte. Ohne
   * Repertoire aus der Sicherung landet sie im Standard-Repertoire ihrer Farbe,
   * dort zählt sie als abweichend und bleibt außen vor.
   */
  async importieren(importiert: Lernkarte[], erlaubt?: Set<string>): Promise<Importergebnis> {
    const nachStellung = new Map(this.karten.map((k) => [k.id, k]))
    const belegteStellungen = new Set(this.karten.map((k) => `${k.farbe}|${k.stellung}`))
    const ergebnis: Importergebnis = { neu: 0, aktualisiert: 0, unveraendert: 0, abweichend: 0 }
    const speichern: Lernkarte[] = []

    for (const karte of importiert) {
      const schluessel = karte.id
      const vorhanden = nachStellung.get(schluessel)
      if (!vorhanden) {
        // Eine neue Karte in einer belegten Stellung braucht ein Repertoire aus der Sicherung
        if (belegteStellungen.has(`${karte.farbe}|${karte.stellung}`) && !erlaubt?.has(karte.id)) {
          ergebnis.abweichend++
          continue
        }
        ergebnis.neu++
      } else if (zuletztGeuebt(karte) > zuletztGeuebt(vorhanden)) {
        ergebnis.aktualisiert++
      } else {
        ergebnis.unveraendert++
        continue
      }
      nachStellung.set(schluessel, karte)
      speichern.push(karte)
    }

    if (speichern.length) {
      await kartenSpeichern(speichern)
      this.karten = [...nachStellung.values()]
      this.jetzt = new Date()
    }
    return ergebnis
  }

  /** Gibt es für diese Farbe in dieser Stellung schon eine Karte, egal mit welchem Zug? */
  hatStellung(farbe: string, stellung: string): boolean {
    return this.karten.some((k) => k.farbe === farbe && k.stellung === stellung)
  }
}

export const kartei = new Kartei()

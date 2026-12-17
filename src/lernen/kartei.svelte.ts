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
   * Fügt Karten hinzu. Gibt es für dieselbe Farbe in derselben Stellung schon
   * eine Karte, bleibt die alte samt Lernstand erhalten.
   */
  async hinzufuegen(neue: Lernkarte[]): Promise<Hinzugefuegt> {
    // Einfache Kopie, falls Karten aus einem reaktiven Zustand kommen (Proxys sind nicht speicherbar)
    neue = $state.snapshot(neue) as Lernkarte[]
    const belegt = new Set(this.karten.map((k) => `${k.farbe}|${k.stellung}`))
    const aufnehmen: Lernkarte[] = []
    for (const karte of neue) {
      const schluessel = `${karte.farbe}|${karte.stellung}`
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
   * - neue Stellung: Karte wird aufgenommen
   * - gleiche Karte: der Lernstand mit der jüngeren letzten Wiederholung gewinnt
   * - gleiche Stellung, anderer Zug: die vorhandene Karte bleibt, die importierte wird übersprungen
   */
  async importieren(importiert: Lernkarte[]): Promise<Importergebnis> {
    const nachStellung = new Map(this.karten.map((k) => [`${k.farbe}|${k.stellung}`, k]))
    const ergebnis: Importergebnis = { neu: 0, aktualisiert: 0, unveraendert: 0, abweichend: 0 }
    const speichern: Lernkarte[] = []

    for (const karte of importiert) {
      const schluessel = `${karte.farbe}|${karte.stellung}`
      const vorhanden = nachStellung.get(schluessel)
      if (!vorhanden) {
        ergebnis.neu++
      } else if (vorhanden.san !== karte.san) {
        ergebnis.abweichend++
        continue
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

  /** Gibt es für diese Farbe in dieser Stellung schon eine Karte? */
  hatStellung(farbe: string, stellung: string): boolean {
    return this.karten.some((k) => k.farbe === farbe && k.stellung === stellung)
  }
}

export const kartei = new Kartei()

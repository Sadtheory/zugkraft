// Reaktive Kartei: alle Lernkarten im Arbeitsspeicher, gespiegelt in IndexedDB
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import type { Lernkarte } from '../repertoire/typen'
import { faelligeKarten, istNeu } from '../srs/scheduler'
import { alleKarten, karteLoeschen, kartenSpeichern } from '../speicher/db'

export interface Hinzugefuegt {
  neu: number
  vorhanden: number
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

  /** Gibt es für diese Farbe in dieser Stellung schon eine Karte? */
  hatStellung(farbe: string, stellung: string): boolean {
    return this.karten.some((k) => k.farbe === farbe && k.stellung === stellung)
  }
}

export const kartei = new Kartei()

// Reaktive Kartei: alle Lernkarten im Arbeitsspeicher, gespiegelt in IndexedDB
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import type { Lernkarte } from '../repertoire/typen'
import { istNeu, zuletztGeuebt } from '../srs/scheduler'
import { heuteDran, NEU_PRO_TAG_STANDARD, tagesplan, tagVon } from '../srs/tagesplan'
import { alleKarten, karteLoeschen, kartenLoeschen, kartenSpeichern } from '../speicher/db'

const LIMIT_SCHLUESSEL = 'zugkraft-neu-pro-tag'
const ZAEHLER_SCHLUESSEL = 'zugkraft-neu-heute'

function gespeichertesLimit(): number {
  try {
    const wert = Number(localStorage.getItem(LIMIT_SCHLUESSEL))
    return localStorage.getItem(LIMIT_SCHLUESSEL) !== null && Number.isFinite(wert) && wert >= 0 ? wert : NEU_PRO_TAG_STANDARD
  } catch {
    return NEU_PRO_TAG_STANDARD
  }
}

function gespeicherterZaehler(): { tag: string; zahl: number } {
  try {
    const wert = JSON.parse(localStorage.getItem(ZAEHLER_SCHLUESSEL) ?? 'null')
    if (wert && typeof wert.tag === 'string' && typeof wert.zahl === 'number') return wert
  } catch {
    // kaputter oder fehlender Eintrag: heute noch nichts gelernt
  }
  return { tag: '', zahl: 0 }
}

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

class Kartei {
  // raw: die Liste wird immer als Ganzes ersetzt. So bleiben die Karten einfache
  // Objekte und lassen sich ohne Umweg in IndexedDB speichern.
  karten = $state.raw<Lernkarte[]>([])
  geladen = $state(false)
  /** wird jede Minute erneuert, damit "fällig" ohne Neuladen stimmt */
  jetzt = $state(new Date())

  /** Wie viele neue Karten man pro Tag lernt, 0 für kein Limit */
  neuProTag = $state(gespeichertesLimit())
  /** Wie viele neue Karten an welchem Tag zum ersten Mal beantwortet wurden */
  private neuGelernt = $state(gespeicherterZaehler())

  /** heute schon zum ersten Mal beantwortete neue Karten, am nächsten Tag wieder 0 */
  neuHeute = $derived(this.neuGelernt.tag === tagVon(this.jetzt) ? this.neuGelernt.zahl : 0)
  /** wie viele neue Karten heute noch drankommen dürfen */
  neuFrei = $derived(this.neuProTag > 0 ? Math.max(0, this.neuProTag - this.neuHeute) : Infinity)
  /** Wiederholungen und neue Karten für heute, über alle Repertoires */
  plan = $derived(tagesplan(this.karten, this.jetzt, this.neuFrei))
  /** alles, was heute drankommt */
  faellig = $derived(heuteDran(this.plan))
  neu = $derived(this.karten.filter(istNeu).length)

  constructor() {
    setInterval(() => (this.jetzt = new Date()), 60_000)
  }

  /** Stellt das Tageslimit für neue Karten ein, 0 für kein Limit */
  limitSetzen(anzahl: number): void {
    this.neuProTag = anzahl
    try {
      localStorage.setItem(LIMIT_SCHLUESSEL, String(anzahl))
    } catch {
      // Ohne localStorage gilt das Limit bis zum Neuladen
    }
  }

  /** Zählt eine neue Karte, die heute zum ersten Mal beantwortet wurde */
  private neueGelernt(): void {
    const tag = tagVon(new Date())
    this.neuGelernt = { tag, zahl: (this.neuGelernt.tag === tag ? this.neuGelernt.zahl : 0) + 1 }
    try {
      localStorage.setItem(ZAEHLER_SCHLUESSEL, JSON.stringify(this.neuGelernt))
    } catch {
      // Ohne localStorage zählt der Tag nur bis zum Neuladen
    }
  }

  async laden(): Promise<void> {
    this.karten = await alleKarten()
    this.geladen = true
  }

  /** Übernimmt Karten, Tageslimit und Zähler, wie ein anderer Tab sie gespeichert hat */
  ausTabUebernehmen(karten: Lernkarte[]): void {
    this.karten = karten
    this.neuProTag = gespeichertesLimit()
    this.neuGelernt = gespeicherterZaehler()
    this.jetzt = new Date()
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
      // Inzwischen kann ein anderer Tab dieselben Karten gemeldet haben
      const da = new Set(this.karten.map((k) => k.id))
      this.karten = [...this.karten, ...aufnehmen.filter((k) => !da.has(k.id))]
      // Neue Karten sind ab jetzt fällig, also die Uhr sofort nachstellen
      this.jetzt = new Date()
    }
    return { neu: aufnehmen.length, vorhanden: neue.length - aufnehmen.length }
  }

  /** Speichert eine bewertete Karte */
  async aktualisieren(karte: Lernkarte): Promise<void> {
    const vorher = this.karten.find((k) => k.id === karte.id)
    // Während der Runde gelöscht, etwa in einem anderen Tab: nicht wieder anlegen
    if (!vorher) return
    if (istNeu(vorher) && !istNeu(karte)) this.neueGelernt()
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
   * dort zählt sie als abweichend und bleibt außen vor. Dasselbe gilt für `ausgelassen`,
   * also Karten, die ihr Repertoire wegen eines anderen Zugs nicht aufgenommen hat.
   */
  async importieren(importiert: Lernkarte[], erlaubt?: Set<string>, ausgelassen?: Set<string>): Promise<Importergebnis> {
    const nachStellung = new Map(this.karten.map((k) => [k.id, k]))
    const belegteStellungen = new Set(this.karten.map((k) => `${k.farbe}|${k.stellung}`))
    const ergebnis: Importergebnis = { neu: 0, aktualisiert: 0, unveraendert: 0, abweichend: 0 }
    const speichern: Lernkarte[] = []

    for (const karte of importiert) {
      const schluessel = karte.id
      const vorhanden = nachStellung.get(schluessel)
      if (!vorhanden) {
        // Eine neue Karte in einer belegten Stellung braucht ein Repertoire aus der Sicherung
        if (ausgelassen?.has(karte.id) || (belegteStellungen.has(`${karte.farbe}|${karte.stellung}`) && !erlaubt?.has(karte.id))) {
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
      const neuer = new Map(speichern.map((k) => [k.id, k]))
      const bisher = new Set(this.karten.map((k) => k.id))
      this.karten = [...this.karten.map((k) => neuer.get(k.id) ?? k), ...speichern.filter((k) => !bisher.has(k.id))]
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

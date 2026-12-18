// Bibliothek: Ordner, Repertoires und Kapitel, gespiegelt in IndexedDB
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Die Lernkarten liegen weiter in der Kartei. Ein Repertoire merkt sich nur, welche
// Karten zu ihm gehören. Dieselbe Stellung hat also genau eine Karte mit einem
// Lernstand, auch wenn sie in mehreren Repertoires steht.
//
// Jede Änderung setzt zuerst den Zustand im Arbeitsspeicher und speichert danach.
// So gehen gleichzeitige Änderungen nicht verloren, wenn das Speichern noch läuft.

import { untrack } from 'svelte'
import { kartei } from './kartei.svelte'
import { kapitelSortiert } from '../repertoire/kapitel'
import type { Farbe, Kapitel, Lernkarte, Mappe, Repertoire } from '../repertoire/typen'
import {
  alleMappen,
  alleRepertoires,
  mappeLoeschen,
  mappeSpeichern,
  repertoireLoeschen,
  repertoireSpeichern,
} from '../speicher/db'

const AKTIV_SCHLUESSEL = 'zugkraft-aktives-repertoire'
export const FARBNAME: Record<Farbe, string> = { white: 'Weiß', black: 'Schwarz' }

/** Kurze, zufällige ID für Ordner, Repertoires und Kapitel */
export function neueId(): string {
  return Math.random().toString(36).slice(2, 10)
}

/** Einfache Kopie ohne Proxys, damit IndexedDB sie speichern kann */
const kopie = <T>(wert: T): T => JSON.parse(JSON.stringify(wert)) as T

function gespeicherteAuswahl(): string | null {
  try {
    return localStorage.getItem(AKTIV_SCHLUESSEL)
  } catch {
    return null
  }
}

class Bibliothek {
  mappen = $state.raw<Mappe[]>([])
  repertoires = $state.raw<Repertoire[]>([])
  geladen = $state(false)
  aktivId = $state<string | null>(gespeicherteAuswahl())

  /** Das Repertoire, das der Editor gerade zeigt */
  aktiv = $derived(this.repertoires.find((r) => r.id === this.aktivId) ?? this.repertoires[0] ?? null)
  /** Die Karten des aktiven Repertoires */
  aktivKarten = $derived(this.aktiv ? this.kartenVon(this.aktiv, kartei.karten) : [])

  async laden(): Promise<void> {
    const [mappen, repertoires] = await Promise.all([alleMappen(), alleRepertoires()])
    this.mappen = mappen.sort((a, b) => a.name.localeCompare(b.name, 'de'))
    this.repertoires = repertoires
    this.geladen = true
  }

  /** Die Karten eines Repertoires in der Reihenfolge der Kartei */
  kartenVon(rep: Repertoire, karten: Lernkarte[] = kartei.karten): Lernkarte[] {
    const ids = new Set(rep.kartenIds)
    return karten.filter((k) => ids.has(k.id))
  }

  waehlen(id: string): void {
    this.aktivId = id
    try {
      localStorage.setItem(AKTIV_SCHLUESSEL, id)
    } catch {
      // Ohne localStorage gilt die Auswahl nur bis zum Neuladen
    }
  }

  /** Repertoires eines Ordners, null für die oberste Ebene, nach Farbe und Name */
  imOrdner(mappeId: string | null): Repertoire[] {
    return this.repertoires
      .filter((r) => r.mappeId === mappeId)
      .sort((a, b) => (a.farbe !== b.farbe ? (a.farbe === 'white' ? -1 : 1) : a.name.localeCompare(b.name, 'de')))
  }

  // ----- Repertoires -----

  private setzen(rep: Repertoire): Promise<void> {
    const neu = kopie(rep)
    const da = this.repertoires.some((r) => r.id === neu.id)
    this.repertoires = da ? this.repertoires.map((r) => (r.id === neu.id ? neu : r)) : [...this.repertoires, neu]
    return repertoireSpeichern(neu)
  }

  private aendern(id: string, aenderung: (rep: Repertoire) => Repertoire): Promise<void> {
    const rep = this.repertoires.find((r) => r.id === id)
    return rep ? this.setzen(aenderung(rep)) : Promise.resolve()
  }

  async anlegen(name: string, farbe: Farbe, mappeId: string | null = null): Promise<Repertoire> {
    const rep: Repertoire = { id: neueId(), name: name.trim() || FARBNAME[farbe], farbe, mappeId, kartenIds: [], kapitel: [] }
    await this.setzen(rep)
    return rep
  }

  umbenennen(id: string, name: string): Promise<void> {
    return this.aendern(id, (r) => ({ ...r, name: name.trim() || r.name }))
  }

  verschieben(id: string, mappeId: string | null): Promise<void> {
    return this.aendern(id, (r) => ({ ...r, mappeId }))
  }

  /** Karten, die nur in diesem Repertoire stehen und beim Entfernen gelöscht würden */
  nurHier(id: string, kartenIds: string[]): string[] {
    return this.nurIn([id], kartenIds)
  }

  /** Karten, die in keinem Repertoire außerhalb von `ids` stehen */
  nurIn(ids: string[], kartenIds: string[]): string[] {
    const anderswo = new Set(this.repertoires.filter((r) => !ids.includes(r.id)).flatMap((r) => r.kartenIds))
    return kartenIds.filter((k) => !anderswo.has(k))
  }

  /** Löscht ein Repertoire. Karten, die in keinem anderen stehen, verschwinden samt Lernstand. */
  async loeschen(id: string): Promise<void> {
    const rep = this.repertoires.find((r) => r.id === id)
    if (!rep) return
    const weg = this.nurHier(id, rep.kartenIds)
    this.repertoires = this.repertoires.filter((r) => r.id !== id)
    if (this.aktivId === id) this.aktivId = null
    await repertoireLoeschen(id)
    await kartei.entfernenMehrere(weg)
  }

  // ----- Karten im Repertoire -----

  /** Nimmt Karten-IDs in ein Repertoire auf */
  aufnehmen(id: string, kartenIds: string[]): Promise<void> {
    return this.aendern(id, (r) => ({ ...r, kartenIds: [...new Set([...r.kartenIds, ...kartenIds])] }))
  }

  /**
   * Nimmt Linien in ein Repertoire auf. Jedes Repertoire hat in einer Stellung nur einen
   * eigenen Zug. Steht dort schon derselbe Zug, passiert nichts. Steht dort ein anderer,
   * wird die Karte übersprungen. Gibt es die Karte schon aus einem anderen Repertoire,
   * kommt sie samt Lernstand dazu, sonst entsteht sie neu. Karten der anderen Farbe
   * landen im Standard-Repertoire ihrer Farbe. Ist `nur` gesetzt, zählen nur diese
   * Karten, etwa ohne die Folgekarten hinter einer Abweichung.
   */
  async linienAufnehmen(id: string, karten: Lernkarte[], nur?: Lernkarte[]): Promise<{ neu: number; vorhanden: number }> {
    const rep = this.repertoires.find((r) => r.id === id)
    if (!rep) return { neu: 0, vorhanden: 0 }
    const erlaubt = nur && new Set(nur.map((k) => k.id))
    karten = karten.filter((k) => !erlaubt || erlaubt.has(k.id))

    let andere = { neu: 0, vorhanden: 0 }
    const fremd = karten.filter((k) => k.farbe !== rep.farbe)
    if (fremd.length) andere = await this.linienAufnehmen((await this.standard(fremd[0].farbe)).id, fremd)

    const imRep = new Map(this.kartenVon(rep).map((k) => [k.stellung, k]))
    const global = new Set(kartei.karten.map((k) => k.id))
    const aufnehmen: Lernkarte[] = []
    for (const k of karten) {
      if (k.farbe !== rep.farbe || imRep.has(k.stellung)) continue
      imRep.set(k.stellung, k)
      aufnehmen.push(k)
    }
    const vorhanden = aufnehmen.filter((k) => global.has(k.id)).length
    // Erst die Zuordnung, dann die Karten: So hält der Abgleich neue Karten nicht für verwaist
    await this.aufnehmen(id, aufnehmen.map((k) => k.id))
    const { neu } = await kartei.hinzufuegen(aufnehmen)
    return { neu: neu + andere.neu, vorhanden: vorhanden + andere.vorhanden }
  }

  /**
   * Nimmt Karten aus einem Repertoire. Karten, die danach in keinem Repertoire mehr
   * stehen, löscht die Kartei samt Lernstand.
   */
  async herausnehmen(id: string, kartenIds: string[]): Promise<void> {
    const weg = new Set(kartenIds)
    const loeschen = this.nurHier(id, kartenIds)
    await this.aendern(id, (r) => ({ ...r, kartenIds: r.kartenIds.filter((k) => !weg.has(k)) }))
    await kartei.entfernenMehrere(loeschen)
  }

  /**
   * Das Repertoire, in das Karten einer Farbe ohne ausdrückliches Ziel kommen:
   * das aktive, wenn die Farbe passt, sonst das erste dieser Farbe. Gibt es keins,
   * entsteht eins mit dem Namen der Farbe.
   */
  async standard(farbe: Farbe): Promise<Repertoire> {
    if (this.aktiv?.farbe === farbe) return this.aktiv
    return this.repertoires.find((r) => r.farbe === farbe) ?? this.anlegen(FARBNAME[farbe], farbe)
  }

  /**
   * Hält Bibliothek und Kartei in Einklang: IDs gelöschter Karten verschwinden aus
   * den Repertoires, Karten ohne Repertoire kommen ins Standard-Repertoire ihrer Farbe.
   * Beim ersten Start mit Karten entstehen so die Repertoires "Weiß" und "Schwarz".
   */
  async abgleichen(karten: Lernkarte[]): Promise<void> {
    const reps = untrack(() => this.repertoires)
    const vorhanden = new Set(karten.map((k) => k.id))
    for (const r of reps) {
      if (r.kartenIds.some((k) => !vorhanden.has(k))) {
        await this.aendern(r.id, (x) => ({ ...x, kartenIds: x.kartenIds.filter((k) => vorhanden.has(k)) }))
      }
    }
    const zugeordnet = new Set(untrack(() => this.repertoires).flatMap((r) => r.kartenIds))
    for (const farbe of ['white', 'black'] as Farbe[]) {
      const ohne = karten.filter((k) => k.farbe === farbe && !zugeordnet.has(k.id)).map((k) => k.id)
      if (ohne.length) await this.aufnehmen((await untrack(() => this.standard(farbe))).id, ohne)
    }
  }

  // ----- Kapitel -----

  async kapitelAnlegen(id: string, name: string, linie: string[]): Promise<Kapitel> {
    const kapitel: Kapitel = { id: neueId(), name: name.trim() || 'Neues Kapitel', linie: [...linie] }
    await this.aendern(id, (r) => ({ ...r, kapitel: kapitelSortiert([...r.kapitel, kapitel]) }))
    return kapitel
  }

  kapitelUmbenennen(id: string, kapitelId: string, name: string): Promise<void> {
    return this.aendern(id, (r) => ({
      ...r,
      kapitel: r.kapitel.map((k) => (k.id === kapitelId && name.trim() ? { ...k, name: name.trim() } : k)),
    }))
  }

  /** Löscht nur die Einteilung. Die Karten bleiben im Repertoire. */
  kapitelLoeschen(id: string, kapitelId: string): Promise<void> {
    return this.aendern(id, (r) => ({ ...r, kapitel: r.kapitel.filter((k) => k.id !== kapitelId) }))
  }

  /** Löscht ein Kapitel samt seinen Karten aus dem Repertoire */
  async kapitelMitKartenLoeschen(id: string, kapitelId: string, kartenIds: string[]): Promise<void> {
    if (kapitelId) await this.kapitelLoeschen(id, kapitelId)
    await this.herausnehmen(id, kartenIds)
  }

  // ----- Ordner -----

  async ordnerAnlegen(name: string): Promise<Mappe> {
    const mappe: Mappe = { id: neueId(), name: name.trim() || 'Neuer Ordner' }
    this.mappen = [...this.mappen, mappe].sort((a, b) => a.name.localeCompare(b.name, 'de'))
    await mappeSpeichern(mappe)
    return mappe
  }

  async ordnerUmbenennen(id: string, name: string): Promise<void> {
    const alt = this.mappen.find((m) => m.id === id)
    if (!alt || !name.trim()) return
    const mappe = { ...alt, name: name.trim() }
    this.mappen = this.mappen.map((m) => (m.id === id ? mappe : m)).sort((a, b) => a.name.localeCompare(b.name, 'de'))
    await mappeSpeichern(mappe)
  }

  /** Löscht einen Ordner. Seine Repertoires rücken auf die oberste Ebene, nichts geht verloren. */
  async ordnerLoeschen(id: string): Promise<void> {
    this.mappen = this.mappen.filter((m) => m.id !== id)
    for (const r of this.repertoires.filter((x) => x.mappeId === id)) await this.verschieben(r.id, null)
    await mappeLoeschen(id)
  }

  /**
   * Löscht einen Ordner samt allen Repertoires darin. Karten, die in keinem
   * Repertoire außerhalb des Ordners stehen, verschwinden samt Lernstand.
   */
  async ordnerMitInhaltLoeschen(id: string): Promise<void> {
    const reps = this.repertoires.filter((r) => r.mappeId === id)
    const ids = reps.map((r) => r.id)
    const weg = this.nurIn(ids, [...new Set(reps.flatMap((r) => r.kartenIds))])
    this.mappen = this.mappen.filter((m) => m.id !== id)
    this.repertoires = this.repertoires.filter((r) => !ids.includes(r.id))
    if (this.aktivId && ids.includes(this.aktivId)) this.aktivId = null
    for (const r of ids) await repertoireLoeschen(r)
    await mappeLoeschen(id)
    await kartei.entfernenMehrere(weg)
  }

  // ----- Sicherung -----

  /** Übernimmt Ordner und Repertoires aus einer Sicherung, ohne Vorhandenes zu verlieren */
  async zusammenfuehren(mappen: Mappe[], repertoires: Repertoire[]): Promise<void> {
    for (const m of mappen) {
      if (!this.mappen.some((x) => x.id === m.id)) {
        this.mappen = [...this.mappen, m].sort((a, b) => a.name.localeCompare(b.name, 'de'))
        await mappeSpeichern(m)
      }
    }
    for (const r of repertoires) {
      const da = this.repertoires.find((x) => x.id === r.id)
      if (!da) await this.setzen(r)
      else
        await this.setzen({
          ...da,
          kartenIds: [...new Set([...da.kartenIds, ...r.kartenIds])],
          kapitel: kapitelSortiert([...da.kapitel, ...r.kapitel.filter((k) => !da.kapitel.some((d) => d.id === k.id))]),
        })
    }
  }
}

export const bibliothek = new Bibliothek()

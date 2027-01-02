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
import { pruefeLinie } from '../repertoire/baum'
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
/** Name des Repertoires, in das Karten einer Farbe ohne ausdrückliches Ziel kommen */
export const STANDARDNAME = 'Eigene Linien'
/** Das Beispiel für neue Nutzer. Eigene Züge landen nie darin, sonst verschwänden sie beim Löschen des Beispiels mit. */
export const BEISPIELNAME = 'Beispiel: Italienisch'

/**
 * Reihenfolge der Ordner: zuerst die festen Ordner "Weiß" und "Schwarz",
 * danach alle anderen nach dem Alphabet
 */
export function ordnerFolge(a: Mappe, b: Mappe): number {
  const rang = (m: Mappe) => (m.farbe === 'white' ? 0 : m.farbe === 'black' ? 1 : 2)
  return rang(a) - rang(b) || a.name.localeCompare(b.name, 'de')
}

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
    this.mappen = mappen.sort(ordnerFolge)
    this.repertoires = repertoires
    // Die Ordner "Weiß" und "Schwarz" gibt es immer, damit man Repertoires dort einsortieren kann
    for (const farbe of ['white', 'black'] as const) {
      if (this.farbOrdner(farbe)) continue
      const mappe: Mappe = { id: `farbe-${farbe}`, name: FARBNAME[farbe], farbe }
      this.mappen = [...this.mappen, mappe].sort(ordnerFolge)
      await mappeSpeichern(mappe)
    }
    // Frühere Standard-Repertoires "Weiß" und "Schwarz" ohne Ordner ziehen in den Ordner
    // ihrer Farbe und heißen dort "Eigene Linien", damit nicht "Weiß / Weiß" dasteht
    for (const r of this.repertoires) {
      const ordner = this.farbOrdner(r.farbe)
      if (ordner && r.mappeId === null && r.name === FARBNAME[r.farbe]) await this.setzen({ ...r, name: STANDARDNAME, mappeId: ordner.id })
    }
    this.geladen = true
  }

  /** Karten, die zuletzt aus einem anderen Tab kamen */
  private ausAnderemTab: Lernkarte[] | null = null

  /** Übernimmt Bibliothek und Karten so, wie ein anderer Tab sie gespeichert hat */
  ausTabUebernehmen(stand: { mappen: Mappe[]; repertoires: Repertoire[]; karten: Lernkarte[] }): void {
    this.ausAnderemTab = stand.karten
    this.mappen = stand.mappen.sort(ordnerFolge)
    this.repertoires = stand.repertoires
    kartei.ausTabUebernehmen(stand.karten)
  }

  /** Der feste Ordner einer Farbe */
  farbOrdner(farbe: Farbe): Mappe | undefined {
    return this.mappen.find((m) => m.farbe === farbe)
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
    const passt = (r: Repertoire | null | undefined) => r?.farbe === farbe && r.name !== BEISPIELNAME
    if (this.aktiv && passt(this.aktiv)) return this.aktiv
    return this.repertoires.find(passt) ?? this.anlegen(STANDARDNAME, farbe, this.farbOrdner(farbe)?.id ?? null)
  }

  /**
   * Hält Bibliothek und Kartei in Einklang: IDs gelöschter Karten verschwinden aus
   * den Repertoires, Karten ohne Repertoire kommen ins Standard-Repertoire ihrer Farbe.
   * Beim ersten Start mit Karten entstehen so die Repertoires "Weiß" und "Schwarz".
   */
  async abgleichen(karten: Lernkarte[]): Promise<void> {
    // Den Stand eines anderen Tabs hält dieser selbst in Ordnung. Mitten in dessen
    // Änderung sähen neue Karten hier verwaist oder gelöscht aus.
    if (karten === this.ausAnderemTab) return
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
    // Kapitel bleiben in der Reihenfolge, in der sie entstehen, etwa wie in einer PGN oder Studie
    await this.aendern(id, (r) => ({ ...r, kapitel: [...r.kapitel, kapitel] }))
    return kapitel
  }

  /**
   * Legt viele Kapitel in einem Schritt an, etwa aus einer PGN mit 30 Kapiteln.
   * Einzeln angelegt würde die Oberfläche nach jedem Kapitel alles neu berechnen.
   * Kapitel, deren Startlinie es schon gibt, werden übersprungen.
   */
  async kapitelAnlegenMehrere(id: string, liste: { name: string; linie: string[] }[]): Promise<number> {
    const rep = this.repertoires.find((r) => r.id === id)
    if (!rep) return 0
    const belegt = new Set(rep.kapitel.map((k) => k.linie.join(' ')))
    const neue: Kapitel[] = []
    for (const { name, linie } of liste) {
      const schluessel = linie.join(' ')
      if (belegt.has(schluessel)) continue
      belegt.add(schluessel)
      neue.push({ id: neueId(), name: name.trim() || 'Neues Kapitel', linie: [...linie] })
    }
    if (neue.length) await this.aendern(id, (r) => ({ ...r, kapitel: [...r.kapitel, ...neue] }))
    return neue.length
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
    this.mappen = [...this.mappen, mappe].sort(ordnerFolge)
    await mappeSpeichern(mappe)
    return mappe
  }

  async ordnerUmbenennen(id: string, name: string): Promise<void> {
    const alt = this.mappen.find((m) => m.id === id)
    if (!alt || !name.trim()) return
    const mappe = { ...alt, name: name.trim() }
    this.mappen = this.mappen.map((m) => (m.id === id ? mappe : m)).sort(ordnerFolge)
    await mappeSpeichern(mappe)
  }

  /** Löscht einen Ordner. Seine Repertoires rücken auf die oberste Ebene, nichts geht verloren. */
  async ordnerLoeschen(id: string): Promise<void> {
    // Die festen Ordner "Weiß" und "Schwarz" bleiben immer
    if (this.mappen.find((m) => m.id === id)?.farbe) return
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
    // Ein fester Ordner "Weiß" oder "Schwarz" wird nur geleert, nicht gelöscht
    const fest = !!this.mappen.find((m) => m.id === id)?.farbe
    if (!fest) this.mappen = this.mappen.filter((m) => m.id !== id)
    this.repertoires = this.repertoires.filter((r) => !ids.includes(r.id))
    if (this.aktivId && ids.includes(this.aktivId)) this.aktivId = null
    for (const r of ids) await repertoireLoeschen(r)
    if (!fest) await mappeLoeschen(id)
    await kartei.entfernenMehrere(weg)
  }

  // ----- Sicherung -----

  /**
   * Übernimmt Ordner und Repertoires aus einer Sicherung, ohne Vorhandenes zu verlieren.
   * Spielt ein eigenes Repertoire in einer Stellung inzwischen einen anderen Zug, bleibt
   * es dabei. Die Karte aus der Sicherung und ihre Folgekarten kommen dann nicht hinein.
   * Gibt die Karten zurück, die deshalb in keinem Repertoire stehen.
   */
  async zusammenfuehren(mappen: Mappe[], repertoires: Repertoire[], karten: Lernkarte[]): Promise<Set<string>> {
    const gesichert = new Map(karten.map((k) => [k.id, k]))
    const ausgelassen = new Set<string>()
    // Feste Ordner der Sicherung gehen in die eigenen festen Ordner derselben Farbe
    const umbenannt = new Map<string, string>()
    for (const m of mappen) {
      const eigener = m.farbe ? this.farbOrdner(m.farbe) : undefined
      if (eigener) {
        umbenannt.set(m.id, eigener.id)
        continue
      }
      if (!this.mappen.some((x) => x.id === m.id)) {
        this.mappen = [...this.mappen, m].sort(ordnerFolge)
        await mappeSpeichern(m)
      }
    }
    for (const roh of repertoires) {
      const r = roh.mappeId && umbenannt.has(roh.mappeId) ? { ...roh, mappeId: umbenannt.get(roh.mappeId)! } : roh
      const da = this.repertoires.find((x) => x.id === r.id)
      if (!da) {
        await this.setzen(r)
        continue
      }
      const eigene = this.kartenVon(da)
      const ids = new Set(da.kartenIds)
      for (const id of r.kartenIds) {
        if (ids.has(id)) continue
        const karte = gesichert.get(id)
        if (karte && pruefeLinie([...karte.linie, karte.san], da.farbe, eigene).konflikt) {
          ausgelassen.add(id)
          continue
        }
        ids.add(id)
      }
      await this.setzen({
        ...da,
        kartenIds: [...ids],
        kapitel: [...da.kapitel, ...r.kapitel.filter((k) => !da.kapitel.some((d) => d.id === k.id))],
      })
    }
    const inRepertoires = new Set(this.repertoires.flatMap((r) => r.kartenIds))
    return new Set([...ausgelassen].filter((id) => !inRepertoires.has(id)))
  }
}

export const bibliothek = new Bibliothek()

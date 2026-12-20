// "Repertoire klauen": aus den Lichess-Partien eines Spielers dessen Eröffnungsrepertoire ableiten
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Die Partien werden zu einem Zugbaum mit Statistik zusammengelegt. Daraus wird für jede
// Stellung, in der der Spieler am Zug ist, genau ein Zug gewählt: der häufigste, der
// erfolgreichste oder der zuletzt gespielte. Für die Gegnerzüge bleiben alle Antworten,
// die oft genug vorkamen. Das Ergebnis ist ein PGN-Baum, aus dem Lernkarten entstehen.

import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { LichessPartie } from '../lichess/api'
import type { PgnKnoten, PgnPartie } from '../repertoire/pgn'
import type { Farbe } from '../repertoire/typen'
import { gebiet, t } from '../sprache/sprache.svelte'
import { partieIstAuswertbar } from './partieAnalyse'

/** So tief wird der Baum höchstens aufgebaut, in Halbzügen */
const BAUM_HALBZUEGE = 40

export type DiebModus = 'haeufig' | 'erfolg' | 'neu'

/** Ein Knoten im Zugbaum des Spielers: die Stellung nach `san` */
export interface SpielerKnoten {
  san: string
  pfad: string[]
  fen: string
  /** so viele Partien erreichten diese Stellung */
  n: number
  /** Punkte des Spielers in diesen Partien */
  punkte: number
  /** Zeitpunkt der jüngsten Partie mit dieser Stellung */
  zuletzt: number
  kinder: Map<string, SpielerKnoten>
}

export interface SpielerBaum {
  wurzel: SpielerKnoten
  farbe: Farbe
  partien: number
  /** Partien, die herausfielen (andere Variante, eigene Startstellung, falsche Farbe) */
  uebersprungen: number
}

function neuerKnoten(san: string, pfad: string[], fen: string): SpielerKnoten {
  return { san, pfad, fen, n: 0, punkte: 0, zuletzt: 0, kinder: new Map() }
}

/** Legt alle Partien eines Spielers mit einer Farbe zu einem Zugbaum zusammen */
export function baueSpielerBaum(liste: LichessPartie[], spielerId: string, farbe: Farbe): SpielerBaum {
  const id = spielerId.toLowerCase()
  const wurzel = neuerKnoten('', [], DEFAULT_POSITION)
  let partien = 0
  let uebersprungen = 0
  for (const p of liste) {
    if (!partieIstAuswertbar(p) || p.players[farbe].user?.id !== id) {
      uebersprungen++
      continue
    }
    partien++
    const punkte = !p.winner ? 0.5 : p.winner === farbe ? 1 : 0
    const zeit = p.createdAt ?? 0
    const zuege = p.moves.split(' ').filter(Boolean).slice(0, BAUM_HALBZUEGE)
    const brett = new Chess()
    let knoten = wurzel
    const zaehle = (k: SpielerKnoten) => {
      k.n++
      k.punkte += punkte
      k.zuletzt = Math.max(k.zuletzt, zeit)
    }
    zaehle(wurzel)
    for (const san of zuege) {
      let kind = knoten.kinder.get(san)
      if (!kind) {
        try {
          brett.move(san)
        } catch {
          break
        }
        kind = neuerKnoten(san, [...knoten.pfad, san], brett.fen())
        knoten.kinder.set(san, kind)
      } else {
        // Stellung ist schon bekannt, das Brett muss trotzdem mitziehen
        brett.load(kind.fen)
      }
      zaehle(kind)
      knoten = kind
    }
  }
  return { wurzel, farbe, partien, uebersprungen }
}

/** Kinder eines Knotens, die häufigsten zuerst */
export function kinderNachHaeufigkeit(k: SpielerKnoten): SpielerKnoten[] {
  return [...k.kinder.values()].sort((a, b) => b.n - a.n || b.zuletzt - a.zuletzt)
}

/** Erfolgswert mit Glättung, damit ein einzelner Sieg nicht 100 % zählt */
export function erfolg(k: SpielerKnoten): number {
  return (k.punkte + 1) / (k.n + 2)
}

/** Wählt in einer Stellung den Zug des Spielers nach dem Modus */
function waehle(k: SpielerKnoten, modus: DiebModus, minPartien: number): SpielerKnoten | undefined {
  const alle = kinderNachHaeufigkeit(k)
  if (!alle.length) return undefined
  if (modus === 'neu') return [...alle].sort((a, b) => b.zuletzt - a.zuletzt)[0]
  const genug = alle.filter((c) => c.n >= minPartien)
  if (!genug.length) return undefined
  if (modus === 'haeufig') return genug[0]
  return [...genug].sort((a, b) => erfolg(b) - erfolg(a) || b.n - a.n)[0]
}

export interface DiebAuswahl {
  /** Züge ab der Grundstellung, ab denen geklaut wird, etwa ["e4"] für "Schwarz gegen 1. e4" */
  start: string[]
  modus: DiebModus
  /** bis zu diesem Halbzug, gezählt ab der Grundstellung */
  bisHalbzug: number
  /** Gegnerzüge und Spielerzüge brauchen mindestens so viele Partien */
  minPartien: number
}

export interface GeklauterZug {
  knoten: SpielerKnoten
  /** Stellung davor, für die Statistik "in x von y Partien" */
  vorher: SpielerKnoten
  eigener: boolean
  kinder: GeklauterZug[]
}

export interface Beute {
  farbe: Farbe
  /** Baum der gewählten Züge ab der Startstellung */
  zuege: GeklauterZug[]
  /** Kette der Startzüge, die vor dem Baum liegen */
  startKette: GeklauterZug[]
  /** Partien, die die Startstellung erreicht haben */
  partien: number
}

/** Wählt aus dem Spielerbaum das Repertoire nach Modus, Tiefe und Mindestzahl */
export function klaue(baum: SpielerBaum, auswahl: DiebAuswahl): Beute | null {
  const eigenesZeichen = baum.farbe === 'white' ? 'w' : 'b'
  const startKette: GeklauterZug[] = []
  let knoten = baum.wurzel
  for (const san of auswahl.start) {
    const kind = knoten.kinder.get(san)
    if (!kind) return null
    startKette.push({ knoten: kind, vorher: knoten, eigener: knoten.fen.split(' ')[1] === eigenesZeichen, kinder: [] })
    knoten = kind
  }
  const besuche = (k: SpielerKnoten): GeklauterZug[] => {
    if (k.pfad.length >= auswahl.bisHalbzug) return []
    if (k.fen.split(' ')[1] === eigenesZeichen) {
      const zug = waehle(k, auswahl.modus, auswahl.minPartien)
      if (!zug) return []
      return [{ knoten: zug, vorher: k, eigener: true, kinder: besuche(zug) }]
    }
    // Gegnerzüge ohne eigene Antwort dahinter ergeben keine Karte und fallen weg
    return kinderNachHaeufigkeit(k)
      .filter((c) => c.n >= auswahl.minPartien)
      .map((c) => ({ knoten: c, vorher: k, eigener: false, kinder: besuche(c) }))
      .filter((z) => z.kinder.length > 0)
  }
  return { farbe: baum.farbe, zuege: besuche(knoten), startKette, partien: knoten.n }
}

function datum(ms: number): string {
  return new Date(ms).toLocaleDateString(gebiet(), { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Erklärung für eine Karte, erscheint im Training nach der Antwort */
function kommentar(name: string, z: { knoten: SpielerKnoten; vorher: SpielerKnoten }): string {
  const { knoten: k, vorher } = z
  const anteil = Math.round((100 * k.n) / Math.max(1, vorher.n))
  const punkte = Math.round((100 * k.punkte) / Math.max(1, k.n))
  return t(
    `${name} spielte hier ${k.san} in ${k.n} von ${vorher.n} Partien (${anteil} %), holte damit ${punkte} % der Punkte, zuletzt am ${datum(k.zuletzt)}.`,
    `${name} played ${k.san} here in ${k.n} of ${vorher.n} games (${anteil} %), scoring ${punkte} %, last on ${datum(k.zuletzt)}.`,
  )
}

/**
 * Macht aus der Beute einen PGN-Baum. So lässt sich derselbe Weg zu Lernkarten
 * nutzen wie beim PGN-Import, samt Vorschau und Kommentaren.
 */
export function beuteAlsPgn(beute: Beute, name: string): PgnPartie {
  const wurzel: PgnKnoten = { san: '', fen: DEFAULT_POSITION, pfad: [], kinder: [] }
  const anhaengen = (eltern: PgnKnoten, z: GeklauterZug): PgnKnoten => {
    const knoten: PgnKnoten = { san: z.knoten.san, fen: z.knoten.fen, pfad: [...z.knoten.pfad], kinder: [], eltern }
    if (z.eigener) knoten.kommentar = kommentar(name, z)
    eltern.kinder.push(knoten)
    return knoten
  }
  const haenge = (eltern: PgnKnoten, liste: GeklauterZug[]) => {
    for (const z of liste) haenge(anhaengen(eltern, z), z.kinder)
  }
  // Erst die Startzüge als Kette, darunter der geklaute Baum
  const anker = beute.startKette.reduce(anhaengen, wurzel)
  haenge(anker, beute.zuege)
  return { kopf: { Event: t(`Repertoire von ${name}`, `Repertoire of ${name}`) }, wurzel, fehler: [], eigeneStartstellung: false }
}

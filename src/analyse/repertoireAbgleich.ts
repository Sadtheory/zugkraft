// Gleicht gespielte Lichess-Partien mit dem eigenen Repertoire (den Lernkarten) ab
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Für jede Partie wird Zug für Zug geprüft, ob man selbst den Repertoirezug gespielt hat
// und ob der Gegner einen Zug gewählt hat, auf den man vorbereitet ist. Stellungen werden
// über die gekürzte FEN verglichen, so zählen auch Zugumstellungen.

import { Chess } from 'chess.js'
import type { LichessPartie } from '../lichess/api'
import { kurzeFen, type Farbe, type Lernkarte } from '../repertoire/typen'
import { partieIstAuswertbar } from './partieAnalyse'

/** Weiter als so viele Halbzüge reicht kaum ein Repertoire */
const MAX_HALBZUEGE = 40

/** Einstellungen für den Abgleich */
export interface AbgleichOptionen {
  /**
   * Erst ab diesem eigenen Zug zählt ein anderer Zug als Fehler. Davor ist er die Wahl
   * einer anderen Eröffnung, etwa 1.e4 c6 statt des gelernten 1...c5.
   */
  abZug?: number
  /** Abweichungen, die man als Absicht markiert hat, siehe `absichtSchluessel` */
  absicht?: ReadonlySet<string>
}

/** Schlüssel einer Abweichung: Farbe, Stellung und der gespielte Zug */
export function absichtSchluessel(karte: Lernkarte, gespielt: string): string {
  return `${karte.farbe}|${karte.stellung}|${gespielt}`
}

/**
 * Was eine Partie über das Repertoire sagt:
 * - abweichung: Man hat selbst einen anderen Zug gespielt als im Repertoire
 * - luecke: Der Gegner hat einen Zug gespielt, auf den man nicht vorbereitet ist
 * - ende: Das Repertoire war zu Ende oder die Partie war vorher vorbei, alles richtig
 * - fremd: Für diese Farbe gibt es gar kein Repertoire
 * - andere: Man hat bewusst etwas anderes gespielt, vor der Zuggrenze oder als Absicht markiert
 */
export type Befund = 'abweichung' | 'luecke' | 'ende' | 'fremd' | 'andere'

export interface AbgleichPartie {
  id: string
  farbe: Farbe
  gegner: string
  punkte: number
  datum?: number
  eroeffnung: string
  /** so viele Halbzüge lang folgte die Partie dem Repertoire */
  imBuch: number
  befund: Befund
  /** Züge bis zur entscheidenden Stellung (vor dem eigenen bzw. dem gegnerischen Zug) */
  linie: string[]
  /** der Zug, der das Repertoire verlassen hat */
  gespielt?: string
  /** bei einer Abweichung: die Karte mit dem Repertoirezug */
  karte?: Lernkarte
  /** bei "andere": vor der Zuggrenze oder als Absicht markiert */
  grund?: 'frueh' | 'absicht'
  /** alle Züge der Partie, zum Durchklicken auf dem Brett */
  zuege: string[]
}

/** Eine eigene Abweichung, über alle Partien zusammengefasst */
export interface Abweichungsgruppe {
  karte: Lernkarte
  linie: string[]
  gespielt: string
  anzahl: number
  punkte: number
}

/** Ein Gegnerzug ohne vorbereitete Antwort, über alle Partien zusammengefasst */
export interface Lueckengruppe {
  farbe: Farbe
  /** Züge bis vor den Gegnerzug */
  linie: string[]
  gegnerzug: string
  anzahl: number
  punkte: number
}

export interface Abgleich {
  partien: AbgleichPartie[]
  abweichungen: Abweichungsgruppe[]
  luecken: Lueckengruppe[]
  /** Partien, für deren Farbe es ein Repertoire gibt, ohne bewusst andere Eröffnungen */
  geprueft: number
  /** Partien, in denen man bewusst etwas anderes gespielt hat */
  andere: number
  /** davon ganz im Repertoire geblieben, bis es zu Ende war */
  sauber: number
  /** durchschnittliche Länge im Repertoire in ganzen Zügen */
  schnittZuege: number
}

/** Bereitet die Kartei für schnelle Abfragen auf */
function verzeichnis(karten: Lernkarte[]) {
  // Verschiedene Repertoires dürfen in derselben Stellung verschiedene Züge haben
  const eigene = new Map<string, Lernkarte[]>()
  // Stellungen, in denen der Gegner am Zug ist und das Repertoire weitergeht
  const gegnerStellungen = new Set<string>()
  for (const k of karten) {
    const schluessel = `${k.farbe}|${k.stellung}`
    eigene.set(schluessel, [...(eigene.get(schluessel) ?? []), k])
    if (k.linie.length) {
      const brett = new Chess()
      k.linie.slice(0, -1).forEach((san) => brett.move(san))
      gegnerStellungen.add(`${k.farbe}|${kurzeFen(brett.fen())}`)
    }
  }
  return { eigene, gegnerStellungen }
}

function eigeneFarbe(p: LichessPartie, benutzerId: string): Farbe | null {
  if (p.players.white.user?.id === benutzerId) return 'white'
  if (p.players.black.user?.id === benutzerId) return 'black'
  return null
}

/** Prüft eine Partie gegen das Repertoire */
function pruefePartie(
  p: LichessPartie,
  farbe: Farbe,
  { eigene, gegnerStellungen }: ReturnType<typeof verzeichnis>,
  abZug: number,
  absicht: ReadonlySet<string>,
): AbgleichPartie {
  const zuege = p.moves.split(' ').filter(Boolean)
  const gegnerFarbe = farbe === 'white' ? 'black' : 'white'
  const ergebnis: AbgleichPartie = {
    id: p.id,
    farbe,
    gegner: p.players[gegnerFarbe].user?.name ?? 'Anonym',
    punkte: !p.winner ? 0.5 : p.winner === farbe ? 1 : 0,
    datum: p.createdAt,
    eroeffnung: p.opening?.name ?? 'Unbekannte Eröffnung',
    imBuch: 0,
    befund: 'ende',
    linie: [],
    zuege,
  }
  const eigenesZeichen = farbe === 'white' ? 'w' : 'b'
  const brett = new Chess()

  for (let i = 0; i < Math.min(zuege.length, MAX_HALBZUEGE); i++) {
    const zug = zuege[i]
    const schluessel = `${farbe}|${kurzeFen(brett.fen())}`
    if (brett.turn() === eigenesZeichen) {
      const moegliche = eigene.get(schluessel)
      if (!moegliche) {
        // Der Gegner hat mit seinem letzten Zug das Repertoire verlassen
        if (i === 0) ergebnis.befund = 'fremd'
        // Der überraschende Gegnerzug zählt nicht mehr als Repertoire
        else Object.assign(ergebnis, { befund: 'luecke', linie: zuege.slice(0, i - 1), gespielt: zuege[i - 1], imBuch: i - 1 })
        return ergebnis
      }
      if (!moegliche.some((k) => k.san === zug)) {
        const karte = moegliche[0]
        const eigenerZug = Math.floor(i / 2) + 1
        const grund = absicht.has(absichtSchluessel(karte, zug)) ? 'absicht' : eigenerZug < abZug ? 'frueh' : undefined
        Object.assign(ergebnis, { befund: grund ? 'andere' : 'abweichung', linie: zuege.slice(0, i), gespielt: zug, karte, grund })
        return ergebnis
      }
    } else if (!gegnerStellungen.has(schluessel)) {
      // Nach dem eigenen Zug endet das Repertoire: alles richtig gespielt
      if (i === 0) ergebnis.befund = 'fremd'
      return ergebnis
    }
    ergebnis.imBuch = i + 1
    try {
      brett.move(zug)
    } catch {
      return ergebnis
    }
  }
  return ergebnis
}

/** Gleicht Partien mit den Lernkarten ab und fasst die Befunde zusammen */
export function gleicheAb(liste: LichessPartie[], benutzerId: string, karten: Lernkarte[], optionen: AbgleichOptionen = {}): Abgleich {
  const register = verzeichnis(karten)
  const abZug = optionen.abZug ?? 1
  const absicht = optionen.absicht ?? new Set<string>()
  const partien: AbgleichPartie[] = []
  for (const p of liste) {
    if (!partieIstAuswertbar(p)) continue
    const farbe = eigeneFarbe(p, benutzerId.toLowerCase())
    if (farbe) partien.push(pruefePartie(p, farbe, register, abZug, absicht))
  }

  const abweichungen = new Map<string, Abweichungsgruppe>()
  const luecken = new Map<string, Lueckengruppe>()
  for (const p of partien) {
    if (p.befund === 'abweichung' && p.karte && p.gespielt) {
      const schluessel = `${p.karte.id}|${p.gespielt}`
      const gruppe = abweichungen.get(schluessel) ?? { karte: p.karte, linie: p.linie, gespielt: p.gespielt, anzahl: 0, punkte: 0 }
      gruppe.anzahl++
      gruppe.punkte += p.punkte
      abweichungen.set(schluessel, gruppe)
    } else if (p.befund === 'luecke' && p.gespielt) {
      // Gleiche Stellung und gleicher Gegnerzug, auch über Zugumstellung
      const brett = new Chess()
      p.linie.forEach((san) => brett.move(san))
      const schluessel = `${p.farbe}|${kurzeFen(brett.fen())}|${p.gespielt}`
      const gruppe = luecken.get(schluessel) ?? { farbe: p.farbe, linie: p.linie, gegnerzug: p.gespielt, anzahl: 0, punkte: 0 }
      gruppe.anzahl++
      gruppe.punkte += p.punkte
      luecken.set(schluessel, gruppe)
    }
  }

  const geprueft = partien.filter((p) => p.befund !== 'fremd' && p.befund !== 'andere')
  const nachHaeufigkeit = <T extends { anzahl: number; linie: string[] }>(a: T, b: T) =>
    b.anzahl - a.anzahl || a.linie.length - b.linie.length
  return {
    partien,
    abweichungen: [...abweichungen.values()].sort(nachHaeufigkeit),
    luecken: [...luecken.values()].sort(nachHaeufigkeit),
    geprueft: geprueft.length,
    andere: partien.filter((p) => p.befund === 'andere').length,
    sauber: geprueft.filter((p) => p.befund === 'ende').length,
    schnittZuege: geprueft.length ? geprueft.reduce((s, p) => s + p.imBuch, 0) / geprueft.length / 2 : 0,
  }
}

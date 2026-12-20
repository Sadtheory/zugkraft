// Kapitel eines Repertoires: Zuordnung der Karten und Vorschläge nach Lichess-Namen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import type { Namensknoten } from '../lernen/namensbaum'
import type { Kapitel, Lernkarte } from './typen'

/** Ist `praefix` der Anfang von `voll`? */
export function beginntMit(voll: string[], praefix: string[]): boolean {
  return praefix.length <= voll.length && praefix.every((san, i) => voll[i] === san)
}

/** Die Züge einer Karte samt Antwort */
const weg = (k: Lernkarte) => [...k.linie, k.san]

/**
 * Das Kapitel einer Karte: das tiefste Kapitel, dessen Startlinie die Karte fortsetzt.
 * So kann ein Kapitel "Najdorf" in einem Kapitel "Sizilianisch" liegen.
 * Karten vor jedem Kapitelbeginn, etwa 1. e4 selbst, gehören zu keinem.
 */
export function kapitelVon(karte: Lernkarte, kapitel: Kapitel[]): Kapitel | null {
  let bestes: Kapitel | null = null
  // Den Weg nur einmal bauen, bei vielen Kapiteln zählt das
  const w = weg(karte)
  for (const k of kapitel) {
    if ((!bestes || k.linie.length > bestes.linie.length) && beginntMit(w, k.linie)) bestes = k
  }
  return bestes
}

/** Kapitel der Länge nach in Zugreihenfolge, damit Unterkapitel hinter ihrem Kapitel stehen */
export function kapitelSortiert(kapitel: Kapitel[]): Kapitel[] {
  return [...kapitel].sort((a, b) => {
    const n = Math.min(a.linie.length, b.linie.length)
    for (let i = 0; i < n; i++) if (a.linie[i] !== b.linie[i]) return a.linie[i] < b.linie[i] ? -1 : 1
    return a.linie.length - b.linie.length
  })
}

export interface Vorschlag {
  name: string
  linie: string[]
}

/**
 * Schlägt Kapitel nach den Lichess-Namen vor. Hat eine Ebene des Namensbaums nur
 * einen Eintrag, etwa "King's Pawn Game" für 1. e4, geht es eine Ebene tiefer.
 * Die erste Ebene mit mehreren Namen liefert die Kapitel. Bereits vorhandene Kapitel
 * mit derselben Startlinie fallen weg.
 */
export function kapitelVorschlaege(wurzel: Namensknoten, vorhanden: Kapitel[]): Vorschlag[] {
  let ebene = wurzel.kinder
  while (ebene.length === 1 && ebene[0].kinder.length) ebene = ebene[0].kinder
  if (ebene.length < 2) return []
  const belegt = new Set(vorhanden.map((k) => k.linie.join(' ')))
  return ebene.filter((n) => !belegt.has(n.pfad.join(' '))).map((n) => ({ name: n.kurz, linie: n.pfad }))
}

/** Die Züge, mit denen alle Karten beginnen, etwa ["e4", "c5"] für ein Sizilianisch-Kapitel */
export function gemeinsamerAnfang(karten: Lernkarte[]): string[] {
  if (!karten.length) return []
  let anfang = weg(karten[0])
  for (const k of karten.slice(1)) {
    const w = weg(k)
    let i = 0
    while (i < anfang.length && i < w.length && anfang[i] === w[i]) i++
    anfang = anfang.slice(0, i)
  }
  return anfang
}

/**
 * Startlinien für Kapitel aus einer Studie oder PGN, aus der Hauptlinie jedes Kapitels.
 * Ein Kapitel beginnt mit dem ersten Zug, in dem seine Hauptlinie sich von allen anderen
 * trennt. So bekommen auch Kapitel, die alle mit 1. d4 Nf6 2. c4 g6 beginnen, je einen
 * eigenen Anfang, und der gemeinsame Stamm davor gehört zu keinem Kapitel.
 * Ist eine Hauptlinie ganz in einer anderen enthalten, beginnt das Kapitel an ihrem Ende.
 * Gleiche Hauptlinien oder leere ergeben null.
 */
export function kapitelAnfaenge(hauptlinien: string[][]): (string[] | null)[] {
  const gemeinsam = (a: string[], b: string[]) => {
    let i = 0
    while (i < a.length && i < b.length && a[i] === b[i]) i++
    return i
  }
  const belegt = new Set<string>()
  return hauptlinien.map((linie, i) => {
    if (!linie.length) return null
    let laenge = 1
    hauptlinien.forEach((andere, j) => {
      if (j !== i) laenge = Math.max(laenge, gemeinsam(linie, andere) + 1)
    })
    const anfang = linie.slice(0, Math.min(laenge, linie.length))
    const schluessel = anfang.join(' ')
    if (belegt.has(schluessel)) return null
    belegt.add(schluessel)
    return anfang
  })
}

// Liniennetz: ordnet den Zugbaum wie einen Netzplan an, jede Linie ist eine Zeile
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)
//
// Ein Halt ist eine Stellung. Die häufigste Fortsetzung läuft geradeaus weiter, jede
// weitere zweigt nach unten in eine eigene Zeile ab. Damit auch große Repertoires
// übersichtlich bleiben, sind tiefe Zweige eingeklappt und lange Strecken ohne
// Abzweig gefaltet. Die Stellung auf dem Brett ist immer zu sehen.

import type { Knoten } from './baum'
import { familieImBaum } from './familie'

/** So viele Zeilen sind von selbst offen */
export const ZEILEN_VON_SELBST = 10

/** Abstand zweier Halte und zweier Zeilen */
const SCHRITT = 58
const ZEILE = 56
const RAND = 34
const FALTE = 76
/** Ab so vielen Zügen ohne Abzweig lohnt eine Falte */
const FALTEN_AB = 3

export interface Halt {
  schluessel: string
  knoten: Knoten
  x: number
  y: number
  /** Eröffnungsfamilie, sie bestimmt die Linienfarbe */
  farbe: number
  /** so viele Abzweige sind hier eingeklappt */
  versteckt: number
}

export interface Strecke {
  schluessel: string
  d: string
  farbe: number
}

export interface Falte {
  /** Schlüssel des letzten gefalteten Zugs. Er bleibt gleich, egal wo auf der Strecke man beginnt. */
  schluessel: string
  x: number
  y: number
  breite: number
  knoten: Knoten[]
}

export interface Linienende {
  schluessel: string
  x: number
  y: number
}

export interface Netz {
  halte: Halt[]
  strecken: Strecke[]
  falten: Falte[]
  enden: Linienende[]
  breite: number
  hoehe: number
}

/** Ein Knoten, der noch einen Platz im Plan braucht */
interface Lage {
  knoten: Knoten
  x: number
  /** null: bekommt die nächste freie Zeile */
  zeile: number | null
  /** der Halt davor */
  von?: { x: number; y: number }
}

export const schluesselVon = (k: Knoten): string => k.pfad.join(' ')

/** Liegt der Knoten auf dem Weg zur Stellung mit diesem Schlüssel? Die Wurzel liegt immer darauf. */
export function aufWeg(schluessel: string, aktiv: string): boolean {
  return !schluessel || aktiv === schluessel || aktiv.startsWith(`${schluessel} `)
}

/**
 * Welche Abzweige offen sind: zuerst die nahe der Grundstellung, bis ZEILEN_VON_SELBST
 * erreicht ist, dazu alle von Hand geöffneten und alle auf der Linie am Brett.
 */
function offeneAbzweige(wurzel: Knoten, aktiv: string, vonHand: ReadonlySet<string>): Set<string> {
  const offen = new Set<string>()
  // Von selbst offene und zusätzlich geöffnete Zeilen zählen getrennt, damit beim
  // Blättern auf dem Brett nicht andere Zweige zuklappen
  let zeilen = 1
  const reihe: { k: Knoten; vonSelbst: boolean }[] = [{ k: wurzel, vonSelbst: true }]
  for (let i = 0; i < reihe.length; i++) {
    const { k, vonSelbst } = reihe[i]
    const s = schluesselVon(k)
    const extra = k.kinder.length - 1
    // Den ersten Abzweig immer zeigen, sonst wäre bei sehr vielen Antworten gar kein Netz da
    const passt = vonSelbst && extra > 0 && (zeilen === 1 || zeilen + extra <= ZEILEN_VON_SELBST)
    const noetig = aktiv !== '' && k.kinder.slice(1).some((kind) => aufWeg(schluesselVon(kind), aktiv))
    if (passt) zeilen += extra
    if (passt || noetig || (extra > 0 && vonHand.has(s))) offen.add(s)
    k.kinder.forEach((kind, j) => {
      if (j === 0 || offen.has(s)) reihe.push({ k: kind, vonSelbst: vonSelbst && (j === 0 || passt) })
    })
  }
  return offen
}

/** Schlüssel aller Abzweige auf dem Weg zu diesen Zügen. Sind sie offen, ist jedes Ziel zu sehen. */
export function abzweigeZu(wurzel: Knoten, ziele: Iterable<string>): string[] {
  const offen = new Set<string>()
  for (const ziel of ziele) {
    let k: Knoten | undefined = wurzel
    while (k) {
      if (k.kinder.length > 1) offen.add(schluesselVon(k))
      k = k.kinder.find((kind) => aufWeg(schluesselVon(kind), ziel))
    }
  }
  return [...offen]
}

/**
 * Berechnet den Netzplan.
 * @param aktiv Stellung auf dem Brett, Züge mit Leerzeichen verbunden
 * @param offenVonHand Schlüssel der von Hand geöffneten Abzweige und Falten
 * @param nichtFalten Züge, die nie in einer Falte verschwinden, im Training die fälligen
 */
export function baueNetz(
  wurzel: Knoten,
  aktiv: string,
  offenVonHand: ReadonlySet<string> = new Set(),
  nichtFalten: (k: Knoten) => boolean = () => false,
): Netz {
  const offen = offeneAbzweige(wurzel, aktiv, offenVonHand)
  const netz: Netz = { halte: [], strecken: [], falten: [], enden: [], breite: 0, hoehe: 0 }
  let naechsteZeile = 1
  const yVon = (zeile: number) => RAND + zeile * ZEILE

  // Die Hauptlinie liegt immer oben auf dem Stapel. Abzweige bekommen ihre Zeile erst,
  // wenn alle Linien darüber fertig sind. So kreuzt sich nichts.
  const stapel: Lage[] = [{ knoten: wurzel, x: RAND, zeile: 0 }]
  while (stapel.length) {
    const lage = stapel.pop()!
    const { knoten, x } = lage
    const farbe = familieImBaum(knoten)
    const zeile = lage.zeile ?? naechsteZeile++
    const y = yVon(zeile)
    const s = schluesselVon(knoten)

    if (lage.von) {
      const { x: vonX, y: vonY } = lage.von
      const d = vonY === y ? `M${vonX} ${y}H${x}` : `M${vonX} ${vonY}V${y - 14}l14 14H${x}`
      netz.strecken.push({ schluessel: s, d, farbe })
    }
    const istOffen = offen.has(s)
    netz.halte.push({ schluessel: s, knoten, x, y, farbe, versteckt: istOffen ? 0 : Math.max(0, knoten.kinder.length - 1) })

    if (!knoten.kinder.length) {
      if (knoten !== wurzel) netz.enden.push({ schluessel: s, x: x + 20, y })
      continue
    }

    // Strecke ohne Abzweig falten: der erste und der letzte Zug bleiben stehen
    const kette: Knoten[] = []
    if (knoten !== wurzel && knoten.kinder.length === 1) {
      for (let k = knoten.kinder[0]; k.kinder.length === 1; k = k.kinder[0]) kette.push(k)
    }
    if (
      kette.length >= FALTEN_AB &&
      !offenVonHand.has(schluesselVon(kette[kette.length - 1])) &&
      !kette.some((k) => schluesselVon(k) === aktiv || nichtFalten(k))
    ) {
      const links = x + 30
      netz.falten.push({ schluessel: schluesselVon(kette[kette.length - 1]), x: links, y, breite: FALTE, knoten: kette })
      stapel.push({ knoten: kette[kette.length - 1].kinder[0], x: links + FALTE + 34, zeile, von: { x, y } })
      continue
    }

    const neue = (istOffen ? knoten.kinder : knoten.kinder.slice(0, 1)).map((kind, i): Lage => ({
      knoten: kind,
      x: x + SCHRITT,
      zeile: i === 0 ? zeile : null,
      von: { x, y },
    }))
    stapel.push(...neue.reverse())
  }

  netz.hoehe = yVon(naechsteZeile - 1) + RAND
  netz.breite = Math.max(...netz.halte.map((h) => h.x)) + RAND
  return netz
}

// Tagesplan: was heute im Training drankommt
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Fällige Wiederholungen kommen immer dran. Neue Karten nur bis zum Tageslimit, sonst
// würde ein großer Import mit Hunderten Karten auf einmal fällig. So wird daraus ein
// Plan über mehrere Tage, wie bei Anki oder Chessable.

import { faelligeKarten, istNeu } from './scheduler'
import { nachVarianten } from '../training/sitzung'
import type { Lernkarte } from '../repertoire/typen'

/** Wie viele neue Karten man ohne eigene Einstellung pro Tag lernt */
export const NEU_PRO_TAG_STANDARD = 20

/** Auswahl in den Einstellungen, 0 steht für "ohne Limit" */
export const NEU_PRO_TAG_WAHL = [5, 10, 20, 30, 50, 100, 0] as const

export interface Tagesplan {
  /** schon geübte Karten, die fällig sind */
  wiederholungen: Lernkarte[]
  /** neue Karten, die heute ins Training kommen */
  neue: Lernkarte[]
  /** neue Karten, die wegen des Limits auf die nächsten Tage warten */
  wartend: number
}

/**
 * Stellt den Plan für heute zusammen. `neuFrei` ist, wie viele neue Karten heute noch
 * erlaubt sind, Infinity für kein Limit. Neue Karten kommen in der Reihenfolge der
 * Varianten dran, so lernt man eine Linie von vorn nach hinten und nicht kreuz und quer.
 */
export function tagesplan(karten: Lernkarte[], jetzt: Date, neuFrei: number): Tagesplan {
  const faellig = faelligeKarten(karten, jetzt)
  const wiederholungen = faellig.filter((k) => !istNeu(k))
  const alleNeuen = nachVarianten(faellig.filter(istNeu))
  const neue = alleNeuen.slice(0, Math.max(0, neuFrei))
  return { wiederholungen, neue, wartend: alleNeuen.length - neue.length }
}

/** Alles, was heute drankommt, in einer Liste */
export function heuteDran(plan: Tagesplan): Lernkarte[] {
  return [...plan.wiederholungen, ...plan.neue]
}

/** Der Kalendertag in Ortszeit, etwa "2026-12-20". Der Zähler für neue Karten beginnt jeden Tag neu. */
export function tagVon(datum: Date): string {
  const zwei = (n: number) => String(n).padStart(2, '0')
  return `${datum.getFullYear()}-${zwei(datum.getMonth() + 1)}-${zwei(datum.getDate())}`
}

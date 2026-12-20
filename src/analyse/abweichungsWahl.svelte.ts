// Was beim Abgleich mit den eigenen Partien als Fehler zählt
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Zwei Dinge merkt sich der Browser:
// - ab welchem eigenen Zug ein anderer Zug als Fehler gilt (Standard: ab Zug 2,
//   denn der erste Zug ist fast immer die Wahl der Eröffnung)
// - Abweichungen, die man mit "War Absicht" als bewusste Entscheidung markiert hat

import { absichtSchluessel } from './repertoireAbgleich'
import type { Farbe, Lernkarte } from '../repertoire/typen'

export const AB_ZUG_STANDARD = 2
export const AB_ZUG_WAHL = [1, 2, 3, 4, 5, 6]

const AB_ZUG = 'zugkraft-abweichung-ab'
const ABSICHT = 'zugkraft-abweichung-absicht'

/** Eine als Absicht markierte Abweichung, mit allem, was die Liste zum Anzeigen braucht */
export interface Absicht {
  schluessel: string
  farbe: Farbe
  /** Züge bis vor den eigenen Zug */
  linie: string[]
  gespielt: string
  /** der Zug im Repertoire */
  san: string
}

function lesen<T>(schluessel: string, standard: T): T {
  try {
    const roh = localStorage.getItem(schluessel)
    return roh === null ? standard : (JSON.parse(roh) as T)
  } catch {
    return standard
  }
}

function schreiben(schluessel: string, wert: unknown): void {
  try {
    localStorage.setItem(schluessel, JSON.stringify(wert))
  } catch {
    // ohne localStorage gilt die Wahl bis zum Neuladen
  }
}

class AbweichungsWahl {
  abZug = $state(AB_ZUG_WAHL.includes(lesen(AB_ZUG, AB_ZUG_STANDARD)) ? lesen(AB_ZUG, AB_ZUG_STANDARD) : AB_ZUG_STANDARD)
  absichten = $state<Absicht[]>(lesen<Absicht[]>(ABSICHT, []).filter((a) => typeof a?.schluessel === 'string'))
  /** für den Abgleich: nur die Schlüssel */
  schluessel = $derived(new Set(this.absichten.map((a) => a.schluessel)))

  abZugSetzen(n: number): void {
    this.abZug = n
    schreiben(AB_ZUG, n)
  }

  /** "War Absicht": Diese Abweichung zählt künftig nicht mehr als Fehler */
  markieren(karte: Lernkarte, linie: string[], gespielt: string): void {
    const schluessel = absichtSchluessel(karte, gespielt)
    if (this.schluessel.has(schluessel)) return
    this.absichten = [...this.absichten, { schluessel, farbe: karte.farbe, linie, gespielt, san: karte.san }]
    schreiben(ABSICHT, this.absichten)
  }

  /** Nimmt die Markierung zurück, die Abweichung zählt wieder als Fehler */
  aufheben(schluessel: string): void {
    this.absichten = this.absichten.filter((a) => a.schluessel !== schluessel)
    schreiben(ABSICHT, this.absichten)
  }
}

export const abweichungsWahl = new AbweichungsWahl()

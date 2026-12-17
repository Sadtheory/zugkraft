// Theorie aus der Lichess-Meisterdatenbank abfragen und zwischenspeichern
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Als "Theorie" gilt, was in Meisterpartien gespielt wurde. Eine Stellung ist noch
// Theorie, solange sie in genug Meisterpartien vorkam. Ein Zug ist Theorie, wenn
// er dort nicht nur ein seltener Einzelfall war.

import { explorer, LichessFehler } from '../lichess/api'
import { kurzeFen } from '../repertoire/typen'
import { theorieLesen, theorieSchreiben } from '../speicher/db'

/** Ab so vielen Meisterpartien gilt eine Stellung als Theorie */
export const MIN_PARTIEN_STELLUNG = 10
/** Ein Zug braucht mindestens so viele Meisterpartien ... */
const MIN_PARTIEN_ZUG = 3
/** ... und mindestens diesen Anteil an allen Partien der Stellung */
const MIN_ANTEIL_ZUG = 0.01

export interface TheorieZug {
  san: string
  partien: number
}

export interface TheorieStellung {
  /** gekürzte FEN als Schlüssel */
  stellung: string
  /** Meisterpartien in dieser Stellung */
  partien: number
  /** Züge nach Häufigkeit sortiert */
  zuege: TheorieZug[]
}

const imSpeicher = new Map<string, TheorieStellung>()
let anfragen = 0

/** Anzahl der Anfragen an Lichess seit dem Start, für die Fortschrittsanzeige */
export function anzahlAnfragen(): number {
  return anfragen
}

function warte(ms: number): Promise<void> {
  return new Promise((fertig) => setTimeout(fertig, ms))
}

/**
 * Liefert die Meistertheorie für eine Stellung.
 * Erst aus dem Arbeitsspeicher, dann aus IndexedDB, sonst von Lichess.
 * Lichess bittet darum, Anfragen nacheinander zu stellen und nach Status 429
 * eine volle Minute zu warten. Daran hält sich diese Funktion.
 */
export async function theorieFuer(fen: string, token: string): Promise<TheorieStellung> {
  const schluessel = kurzeFen(fen)
  const bekannt = imSpeicher.get(schluessel) ?? (await theorieLesen(schluessel))
  if (bekannt) {
    imSpeicher.set(schluessel, bekannt)
    return bekannt
  }

  for (;;) {
    try {
      anfragen++
      const antwort = await explorer(fen, 'masters', token)
      const eintrag: TheorieStellung = {
        stellung: schluessel,
        partien: antwort.white + antwort.draws + antwort.black,
        zuege: antwort.moves
          .map((z) => ({ san: z.san, partien: z.white + z.draws + z.black }))
          .sort((a, b) => b.partien - a.partien),
      }
      imSpeicher.set(schluessel, eintrag)
      await theorieSchreiben(eintrag)
      return eintrag
    } catch (fehler) {
      if (fehler instanceof LichessFehler && fehler.status === 429) {
        await warte(60_000)
        continue
      }
      throw fehler
    }
  }
}

/** Ist die Stellung noch Theorie? */
export function stellungIstTheorie(st: TheorieStellung): boolean {
  return st.partien >= MIN_PARTIEN_STELLUNG
}

/** Ist der Zug in dieser Stellung ein Theoriezug? */
export function zugIstTheorie(st: TheorieStellung, san: string): boolean {
  const zug = st.zuege.find((z) => z.san === san)
  if (!zug) return false
  return zug.partien >= Math.max(MIN_PARTIEN_ZUG, st.partien * MIN_ANTEIL_ZUG)
}

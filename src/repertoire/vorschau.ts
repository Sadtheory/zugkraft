// Vergleicht neue Karten (aus PGN, Studie oder einem geklauten Repertoire) mit der Kartei
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { zugTextKurz, type KartenAusPartie } from './pgn'
import type { Lernkarte } from './typen'

export interface Vorschau {
  /** Karten, die übernommen werden */
  neu: Lernkarte[]
  /** schon mit demselben Zug in der Kartei */
  vorhanden: number
  /** in der Kartei steht in derselben Stellung ein anderer Zug */
  abweichend: { linie: string; alt: string; neu: string }[]
  /** zwei Quellen sagen in derselben Stellung etwas anderes, die erste gilt */
  mehrdeutig: { linie: string; genommen: string; verworfen: string }[]
  /** Karten hinter einem Widerspruch, die deshalb nicht übernommen werden */
  folgekarten: number
}

/**
 * Prüft Kartengruppen in ihrer Reihenfolge gegen die Kartei. Hinter einem abweichenden
 * oder verworfenen eigenen Zug wird nichts übernommen, sonst entstünden Karten für eine
 * Linie, die man so gar nicht spielt.
 */
export function vergleicheMitKartei(bestandKarten: Lernkarte[], gruppen: KartenAusPartie[]): Vorschau {
  const bestand = new Map(bestandKarten.map((k) => [`${k.farbe}|${k.stellung}`, k]))
  const gesehen = new Map<string, Lernkarte>()
  const neu: Lernkarte[] = []
  let vorhanden = 0
  const abweichend: Vorschau['abweichend'] = []
  const mehrdeutig: Vorschau['mehrdeutig'] = []
  // Linien hinter einem verworfenen eigenen Zug, als "farbe|zug zug zug "
  const gesperrt: string[] = []
  let folgekarten = 0

  for (const { karten, mehrdeutig: md } of gruppen) {
    md.forEach((m) => mehrdeutig.push({ linie: zugTextKurz(m.linie), genommen: m.genommen, verworfen: m.verworfen }))
    // Die Karten kommen in Tiefensuche, ein Zug also immer vor seinen Folgezügen
    for (const karte of karten) {
      const weg = `${karte.farbe}|${karte.linie.join(' ')} `
      if (gesperrt.some((g) => weg.startsWith(g))) {
        folgekarten++
        continue
      }
      const schluessel = `${karte.farbe}|${karte.stellung}`
      const sperren = () => gesperrt.push(`${karte.farbe}|${[...karte.linie, karte.san].join(' ')} `)
      const frueher = gesehen.get(schluessel)
      if (frueher) {
        if (frueher.san !== karte.san) {
          mehrdeutig.push({ linie: zugTextKurz(karte.linie), genommen: frueher.san, verworfen: karte.san })
          sperren()
        }
        continue
      }
      gesehen.set(schluessel, karte)
      const alt = bestand.get(schluessel)
      if (!alt) neu.push(karte)
      else if (alt.san === karte.san) vorhanden++
      else {
        abweichend.push({ linie: zugTextKurz(karte.linie), alt: alt.san, neu: karte.san })
        sperren()
      }
    }
  }
  return { neu, vorhanden, abweichend, mehrdeutig, folgekarten }
}

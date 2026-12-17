// Export und Import der Lernkarten als JSON-Datei, etwa für ein anderes Gerät
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { Chess } from 'chess.js'
import type { Card } from 'ts-fsrs'
import { kartenId, kurzeFen, type Farbe, type Kartenquelle, type Lernkarte } from '../repertoire/typen'

const FORMAT = 'zugkraft-lernkarten'
const VERSION = 1

interface Exportdatei {
  format: typeof FORMAT
  version: number
  exportiert: string
  karten: Lernkarte[]
}

/** Erzeugt die Exportdatei und startet den Download im Browser */
export function exportieren(karten: Lernkarte[], jetzt = new Date()): void {
  const datei: Exportdatei = { format: FORMAT, version: VERSION, exportiert: jetzt.toISOString(), karten }
  const blob = new Blob([JSON.stringify(datei, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `zugkraft-lernkarten-${jetzt.toISOString().slice(0, 10)}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export interface Einlesen {
  karten: Lernkarte[]
  /** Karten, die nicht gelesen werden konnten, mit Grund */
  fehlerhaft: string[]
}

const FARBEN: Farbe[] = ['white', 'black']
const QUELLEN: Kartenquelle[] = ['brett', 'analyse', 'pgn']

function istObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert)
}

function datum(wert: unknown): Date | null {
  if (typeof wert !== 'string' && !(wert instanceof Date)) return null
  const d = new Date(wert)
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Prüft eine einzelne Karte aus der Datei. Die Linie wird nachgespielt, damit nur
 * Karten mit legalen Zügen und passender Stellung in die Kartei kommen.
 */
function pruefeKarte(roh: unknown): Lernkarte | string {
  if (!istObjekt(roh)) return 'kein Objekt'
  const { farbe, san, linie, quelle, eroeffnung, kommentar, fsrs } = roh
  if (!FARBEN.includes(farbe as Farbe)) return 'unbekannte Farbe'
  if (typeof san !== 'string') return 'Zug fehlt'
  if (!Array.isArray(linie) || !linie.every((z) => typeof z === 'string')) return 'Linie fehlt'
  if (!istObjekt(fsrs)) return 'Lernstand fehlt'

  // Linie nachspielen und prüfen, ob die richtige Farbe am Zug ist und der Zug legal ist
  const brett = new Chess()
  try {
    for (const z of linie as string[]) brett.move(z)
  } catch {
    return `Linie ${(linie as string[]).join(' ')} ist nicht legal`
  }
  if ((brett.turn() === 'w' ? 'white' : 'black') !== farbe) return 'falsche Farbe am Zug'
  const stellung = kurzeFen(brett.fen())
  try {
    brett.move(san)
  } catch {
    return `Zug ${san} ist in dieser Stellung nicht legal`
  }

  const due = datum(fsrs.due)
  if (!due) return 'Fälligkeitsdatum fehlt'
  const lastReview = fsrs.last_review == null ? undefined : (datum(fsrs.last_review) ?? undefined)
  if (typeof fsrs.state !== 'number' || typeof fsrs.reps !== 'number') return 'Lernstand unvollständig'

  return {
    id: kartenId(farbe as Farbe, stellung, san),
    repertoireId: farbe as Farbe,
    farbe: farbe as Farbe,
    stellung,
    san,
    linie: linie as string[],
    quelle: QUELLEN.includes(quelle as Kartenquelle) ? (quelle as Kartenquelle) : 'brett',
    eroeffnung: typeof eroeffnung === 'string' ? eroeffnung : undefined,
    kommentar: typeof kommentar === 'string' ? kommentar : undefined,
    fsrs: { ...(fsrs as unknown as Card), due, last_review: lastReview },
  }
}

/** Liest eine Exportdatei und gibt die gültigen Karten zurück */
export async function einlesen(datei: File): Promise<Einlesen> {
  let daten: unknown
  try {
    daten = JSON.parse(await datei.text())
  } catch {
    throw new Error('Die Datei ist kein gültiges JSON.')
  }
  if (!istObjekt(daten) || daten.format !== FORMAT || !Array.isArray(daten.karten)) {
    throw new Error('Die Datei ist kein Zugkraft-Kartenexport.')
  }
  if (typeof daten.version !== 'number' || daten.version > VERSION) {
    throw new Error('Die Datei stammt aus einer neueren Version von Zugkraft.')
  }

  const karten: Lernkarte[] = []
  const fehlerhaft: string[] = []
  daten.karten.forEach((roh, i) => {
    const ergebnis = pruefeKarte(roh)
    if (typeof ergebnis === 'string') fehlerhaft.push(`Karte ${i + 1}: ${ergebnis}`)
    else karten.push(ergebnis)
  })
  return { karten, fehlerhaft }
}

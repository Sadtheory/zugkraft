// Export und Import der Lernkarten als JSON-Datei, etwa für ein anderes Gerät
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import type { Card } from 'ts-fsrs'
import { t } from '../sprache/sprache.svelte'
import { fenNach, GRUNDSTELLUNG } from './namensbaum'
import { kartenId, kurzeFen, type Farbe, type Kartenquelle, type Lernkarte, type Mappe, type Repertoire } from '../repertoire/typen'

const FORMAT = 'zugkraft-lernkarten'
// Version 2: Ordner und Repertoires der Bibliothek kommen mit in die Datei
const VERSION = 2

interface Exportdatei {
  format: typeof FORMAT
  version: number
  exportiert: string
  karten: Lernkarte[]
  bibliothek?: Bibliotheksdaten
}

export interface Bibliotheksdaten {
  mappen: Mappe[]
  repertoires: Repertoire[]
}

/** Erzeugt die Exportdatei und startet den Download im Browser */
export function exportieren(karten: Lernkarte[], bibliothek?: Bibliotheksdaten, jetzt = new Date()): void {
  const datei: Exportdatei = { format: FORMAT, version: VERSION, exportiert: jetzt.toISOString(), karten, bibliothek }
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
  /** Ordner und Repertoires, falls die Datei sie enthält */
  bibliothek: Bibliotheksdaten | null
}

/** Liest Ordner und Repertoires aus der Datei. Unlesbare Einträge fallen weg. */
function pruefeBibliothek(roh: unknown): Bibliotheksdaten | null {
  if (!istObjekt(roh) || !Array.isArray(roh.mappen) || !Array.isArray(roh.repertoires)) return null
  const text = (w: unknown): w is string => typeof w === 'string' && w.length > 0
  const zuege = (w: unknown): w is string[] => Array.isArray(w) && w.every((z) => typeof z === 'string')
  const mappen = roh.mappen.filter((m): m is Mappe => istObjekt(m) && text(m.id) && text(m.name))
  const repertoires = roh.repertoires.flatMap((r): Repertoire[] => {
    if (!istObjekt(r) || !text(r.id) || !text(r.name) || !FARBEN.includes(r.farbe as Farbe)) return []
    const kapitel = Array.isArray(r.kapitel)
      ? r.kapitel.filter((k) => istObjekt(k) && text(k.id) && text(k.name) && zuege(k.linie))
      : []
    return [
      {
        id: r.id,
        name: r.name,
        farbe: r.farbe as Farbe,
        mappeId: text(r.mappeId) && mappen.some((m) => m.id === r.mappeId) ? r.mappeId : null,
        kartenIds: zuege(r.kartenIds) ? r.kartenIds : [],
        kapitel: kapitel as Repertoire['kapitel'],
      },
    ]
  })
  return { mappen, repertoires }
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
  if (!Array.isArray(linie) || !linie.every((z) => typeof z === 'string')) return t('Linie fehlt', 'line missing')
  if (!istObjekt(fsrs)) return t('Lernstand fehlt', 'progress missing')

  // Linie nachspielen und prüfen, ob die richtige Farbe am Zug ist und der Zug legal ist
  // Karten eines Repertoires teilen sich viele Züge, fenNach rechnet jeden davon nur einmal
  let fen: string | null = GRUNDSTELLUNG
  for (const z of linie as string[]) fen = fen && fenNach(fen, z)
  if (!fen) {
    return t(`Linie ${(linie as string[]).join(' ')} ist nicht legal`, `line ${(linie as string[]).join(' ')} is not legal`)
  }
  if ((fen.split(' ')[1] === 'w' ? 'white' : 'black') !== farbe) return t('falsche Farbe am Zug', 'wrong side to move')
  const stellung = kurzeFen(fen)
  if (!fenNach(fen, san)) {
    return t(`Zug ${san} ist in dieser Stellung nicht legal`, `move ${san} is not legal in this position`)
  }

  const due = datum(fsrs.due)
  if (!due) return t('Fälligkeitsdatum fehlt', 'due date missing')
  const lastReview = fsrs.last_review == null ? undefined : (datum(fsrs.last_review) ?? undefined)
  // Nur bekannte Felder mit echten Zahlen übernehmen, eine kaputte Datei soll den Lernplan nicht verderben
  const zahl = (w: unknown): number => (typeof w === 'number' && Number.isFinite(w) && w >= 0 ? w : 0)
  if (![0, 1, 2, 3].includes(fsrs.state as number) || typeof fsrs.reps !== 'number') return t('Lernstand unvollständig', 'progress incomplete')
  const geprueft: Card = {
    due,
    stability: zahl(fsrs.stability),
    difficulty: zahl(fsrs.difficulty),
    elapsed_days: zahl(fsrs.elapsed_days),
    scheduled_days: zahl(fsrs.scheduled_days),
    reps: zahl(fsrs.reps),
    lapses: zahl(fsrs.lapses),
    state: fsrs.state as Card['state'],
    last_review: lastReview,
  }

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
    fsrs: geprueft,
  }
}

/** Liest eine Exportdatei und gibt die gültigen Karten zurück */
export async function einlesen(datei: File): Promise<Einlesen> {
  let daten: unknown
  const text = await datei.text()
  try {
    daten = JSON.parse(text)
  } catch {
    // Häufige Verwechslung: Hier gehört die Sicherung hin, eine PGN dagegen in den Repertoire-Reiter
    if (/\.pgn$/i.test(datei.name) || /^\s*\[Event "/m.test(text)) {
      throw new Error(t('Das ist eine PGN-Datei. Lies sie im Reiter „Repertoire“ mit „↥ Importieren“ ein.', 'This is a PGN file. Load it in the “Repertoire” tab with “↥ Import”.'))
    }
    throw new Error(t('Die Datei ist kein gültiges JSON.', 'The file is not valid JSON.'))
  }
  if (!istObjekt(daten) || daten.format !== FORMAT || !Array.isArray(daten.karten)) {
    throw new Error(t('Die Datei ist kein Zugkraft-Kartenexport.', 'The file is not a Zugkraft card export.'))
  }
  if (typeof daten.version !== 'number' || daten.version > VERSION) {
    throw new Error(t('Die Datei stammt aus einer neueren Version von Zugkraft.', 'The file comes from a newer version of Zugkraft.'))
  }

  const karten: Lernkarte[] = []
  const fehlerhaft: string[] = []
  daten.karten.forEach((roh, i) => {
    const ergebnis = pruefeKarte(roh)
    if (typeof ergebnis === 'string') fehlerhaft.push(`Karte ${i + 1}: ${ergebnis}`)
    else karten.push(ergebnis)
  })
  return { karten, fehlerhaft, bibliothek: pruefeBibliothek(daten.bibliothek) }
}

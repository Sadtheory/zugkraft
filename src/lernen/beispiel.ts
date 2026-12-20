// Beispiel-Repertoire zum Ausprobieren: ein paar Züge Italienisch als Weiß
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Neue Nutzer sollen das Training sofort sehen können, ohne erst eine Linie zu
// spielen. Das Beispiel ist ein eigenes Repertoire und lässt sich mit × wieder löschen.

import { bibliothek } from './bibliothek.svelte'
import { kartenAusLinie } from '../repertoire/karten'

export const BEISPIELNAME = 'Beispiel: Italienisch'

/** Drei kurze Linien, zusammen sieben Lernkarten für Weiß */
const LINIEN = [
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3'],
  ['e4', 'e5', 'Nf3', 'd6', 'd4'],
]

/** true, solange das Beispiel-Repertoire existiert */
export function beispielDa(): boolean {
  return bibliothek.repertoires.some((r) => r.name === BEISPIELNAME)
}

/** Legt das Beispiel-Repertoire im Ordner "Weiß" an und gibt die Zahl der Karten zurück */
export async function beispielAnlegen(): Promise<number> {
  if (beispielDa()) return 0
  const rep = await bibliothek.anlegen(BEISPIELNAME, 'white', bibliothek.farbOrdner('white')?.id ?? null)
  const { neu, vorhanden } = await bibliothek.linienAufnehmen(rep.id, LINIEN.flatMap((l) => kartenAusLinie(l, 'white', 'Italian Game')))
  return neu + vorhanden
}

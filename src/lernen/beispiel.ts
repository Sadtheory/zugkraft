// Beispiel-Repertoire zum Ausprobieren: ein paar Züge Italienisch als Weiß
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Neue Nutzer sollen das Training sofort sehen können, ohne erst eine Linie zu
// spielen. Das Beispiel ist ein eigenes Repertoire und lässt sich mit × wieder löschen.

import { kartei } from './kartei.svelte'
import { BEISPIELNAME, bibliothek } from './bibliothek.svelte'
import { kartenAusLinie } from '../repertoire/karten'

/** Drei kurze Linien, zusammen sieben Lernkarten für Weiß */
const LINIEN = [
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd4'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3'],
  ['e4', 'e5', 'Nf3', 'd6', 'd4'],
]

/** true, wenn es nur Karten aus dem Beispiel gibt, also noch nichts Eigenes */
export function nurBeispiel(): boolean {
  const rep = bibliothek.repertoires.find((r) => r.name === BEISPIELNAME)
  return !!rep && kartei.karten.length > 0 && kartei.karten.every((k) => rep.kartenIds.includes(k.id))
}

/** Legt das Beispiel-Repertoire im Ordner "Weiß" an oder füllt ein vorhandenes wieder auf */
export async function beispielAnlegen(): Promise<void> {
  const rep =
    bibliothek.repertoires.find((r) => r.name === BEISPIELNAME) ??
    (await bibliothek.anlegen(BEISPIELNAME, 'white', bibliothek.farbOrdner('white')?.id ?? null))
  await bibliothek.linienAufnehmen(rep.id, LINIEN.flatMap((l) => kartenAusLinie(l, 'white', 'Italian Game')))
}

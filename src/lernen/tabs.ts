// Mehrere offene Tabs: Jeder übernimmt, was ein anderer gespeichert hat
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)
//
// Ein Repertoire wird immer als Ganzes gespeichert. Ohne diesen Abgleich würde ein Tab
// mit altem Stand bei seiner nächsten Änderung die Karten des anderen überschreiben.

import { beiAenderungInAnderemTab, gesamterStand } from '../speicher/db'
import { bibliothek } from './bibliothek.svelte'
import { kartei } from './kartei.svelte'

/** So lange muss es ruhig sein, damit mehrere Schritte einer Änderung zusammen ankommen */
const RUHE_MS = 100

let wartet: ReturnType<typeof setTimeout> | undefined

function bald(): void {
  clearTimeout(wartet)
  wartet = setTimeout(() => void uebernehmen(), RUHE_MS)
}

async function uebernehmen(): Promise<void> {
  if (!kartei.geladen || !bibliothek.geladen) return bald()
  const { mappen, repertoires } = bibliothek
  const { karten } = kartei
  const stand = await gesamterStand()
  // Hat sich hier beim Lesen selbst etwas geändert, fehlt es im gelesenen Stand
  if (mappen !== bibliothek.mappen || repertoires !== bibliothek.repertoires || karten !== kartei.karten) return bald()
  bibliothek.ausTabUebernehmen(stand)
}

/** Einmal beim Start aufrufen */
export function tabsVerbinden(): void {
  beiAenderungInAnderemTab(bald)
}

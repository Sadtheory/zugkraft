// Schickt ein Repertoire direkt in Lichess-Studien, ein Kapitel pro Eröffnung
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Ablauf für eine neue Studie: anlegen, PGN als Kapitel einfügen, dann das leere
// Kapitel löschen, das Lichess beim Anlegen mitliefert. Passt nicht alles in eine
// Studie, entstehen weitere mit „(Teil 2)“ und so weiter.

import { kapitelIds, kapitelLoeschen, pgnInStudie, studieAnlegen, type Sichtbarkeit } from './api'
import { KAPITEL_JE_STUDIE } from '../repertoire/pgnExport'
import { t } from '../sprache/sprache.svelte'

export type Ziel = { art: 'neu'; name: string; sichtbarkeit: Sichtbarkeit } | { art: 'bestehend'; id: string; name: string }

export interface GesendeteStudie {
  id: string
  name: string
  kapitel: number
}

export interface SendeErgebnis {
  studien: GesendeteStudie[]
  /** Hinweis von Lichess, wenn einzelne Kapitel nicht eingefügt werden konnten */
  warnung: string | null
}

/** Teilt die Kapitel in Gruppen, die in eine Studie passen */
export function verteilen<T>(kapitel: T[], jeStudie: number): T[][] {
  const gruppen: T[][] = []
  for (let i = 0; i < kapitel.length; i += jeStudie) gruppen.push(kapitel.slice(i, i + jeStudie))
  return gruppen
}

export function studienLinkVon(id: string): string {
  return `https://lichess.org/study/${id}`
}

/**
 * Sendet die Kapitel an Lichess. `fortschritt` bekommt kurze Meldungen für die Anzeige.
 * Anfragen gehen nacheinander, wie Lichess es verlangt.
 */
export async function anLichessSenden(
  token: string,
  kapitel: string[],
  orientierung: 'white' | 'black',
  ziel: Ziel,
  fortschritt: (text: string) => void = () => {},
): Promise<SendeErgebnis> {
  const warnungen: string[] = []
  const studien: GesendeteStudie[] = []

  if (ziel.art === 'bestehend') {
    fortschritt(t('Prüfe die Studie …', 'Checking the study …'))
    const frei = KAPITEL_JE_STUDIE - (await kapitelIds(ziel.id, token)).length
    if (kapitel.length > frei) {
      throw new Error(
        t(
          `In „${ziel.name}“ ist nur noch Platz für ${frei} Kapitel, gebraucht werden ${kapitel.length}. Lege besser eine neue Studie an.`,
          `“${ziel.name}” only has room for ${frei} chapters, ${kapitel.length} are needed. Better create a new study.`,
        ),
      )
    }
    fortschritt(t(`Füge ${kapitel.length} Kapitel ein …`, `Adding ${kapitel.length} chapters …`))
    const antwort = await pgnInStudie(token, ziel.id, kapitel.join('\n'), orientierung)
    if (antwort.fehler) warnungen.push(antwort.fehler)
    studien.push({ id: ziel.id, name: ziel.name, kapitel: antwort.kapitel.length })
    return { studien, warnung: warnungen.join(' ') || null }
  }

  // Neue Studien: eine Stelle bleibt frei für das leere Startkapitel, bis es gelöscht ist
  const gruppen = verteilen(kapitel, KAPITEL_JE_STUDIE - 1)
  for (const [i, gruppe] of gruppen.entries()) {
    const name = gruppen.length > 1 ? `${ziel.name} (${t('Teil', 'part')} ${i + 1})` : ziel.name
    fortschritt(gruppen.length > 1 ? t(`Lege Studie ${i + 1} von ${gruppen.length} an …`, `Creating study ${i + 1} of ${gruppen.length} …`) : t('Lege die Studie an …', 'Creating the study …'))
    const id = await studieAnlegen(token, name, ziel.sichtbarkeit)
    const leer = await kapitelIds(id, token)
    fortschritt(t(`Füge ${gruppe.length} Kapitel ein …`, `Adding ${gruppe.length} chapters …`))
    const antwort = await pgnInStudie(token, id, gruppe.join('\n'), orientierung)
    if (antwort.fehler) warnungen.push(antwort.fehler)
    // Das leere Startkapitel nur löschen, wenn wirklich Kapitel dazugekommen sind
    if (antwort.kapitel.length) for (const k of leer) await kapitelLoeschen(token, id, k)
    studien.push({ id, name, kapitel: antwort.kapitel.length })
  }
  return { studien, warnung: warnungen.join(' ') || null }
}

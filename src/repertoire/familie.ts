// Eröffnungsfamilien mit fester Linienfarbe, etwa Offene Spiele rot und Sizilianisch blau
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)
//
// Die ersten beiden Halbzüge legen die Familie fest. So hat dieselbe Eröffnung in jedem
// Repertoire und in jedem Reiter dieselbe Farbe. Die Farben stehen in style.css.

import { t } from '../sprache/sprache.svelte'
import type { Knoten } from './baum'

export const FAMILIEN = 8
const WEITERE_E4 = 4
const ANDERE = 7

const NACH_ZUEGEN: Record<string, number> = {
  'e4 e5': 0,
  'e4 c5': 1,
  'e4 e6': 2,
  'e4 c6': 3,
  'd4 d5': 5,
  'd4 Nf6': 6,
}

/** Familie einer Zugfolge, null solange sie noch offen ist, etwa nach 1. e4 */
export function familieVon(pfad: string[]): number | null {
  if (!pfad.length) return null
  if (pfad[0] !== 'e4' && pfad[0] !== 'd4') return ANDERE
  if (pfad.length < 2) return null
  return NACH_ZUEGEN[`${pfad[0]} ${pfad[1]}`] ?? (pfad[0] === 'e4' ? WEITERE_E4 : ANDERE)
}

/** Familie eines Knotens. Ist sie noch offen, zählt seine häufigste Fortsetzung. */
export function familieImBaum(knoten: Knoten): number {
  let k = knoten
  while (familieVon(k.pfad) === null && k.kinder.length) k = k.kinder[0]
  return familieVon(k.pfad) ?? ANDERE
}

export function familienName(familie: number): string {
  return [
    t('Offene Spiele', 'Open games'),
    t('Sizilianisch', 'Sicilian'),
    t('Französisch', 'French'),
    t('Caro-Kann', 'Caro-Kann'),
    t('Weitere 1.\u00a0e4', 'Other 1.\u00a0e4'),
    t('Geschlossene Spiele', 'Closed games'),
    t('Indisch', 'Indian'),
    t('Andere Eröffnungen', 'Other openings'),
  ][familie]
}

/** CSS-Farbe einer Familie */
export const familienFarbe = (familie: number): string => `var(--linie-${familie})`

/** Alle Familien im Baum mit der Zahl ihrer Linien, die größte zuerst */
export function familienIm(wurzel: Knoten): { familie: number; linien: number }[] {
  const zahl = new Map<number, number>()
  const stapel = [wurzel]
  while (stapel.length) {
    const k = stapel.pop()!
    if (!k.kinder.length && k.pfad.length) {
      const f = familieImBaum(k)
      zahl.set(f, (zahl.get(f) ?? 0) + 1)
    }
    stapel.push(...k.kinder)
  }
  return [...zahl].map(([familie, linien]) => ({ familie, linien })).sort((a, b) => b.linien - a.linien || a.familie - b.familie)
}

/** Der Baum nur mit den Linien einer Familie */
export function nurFamilie(knoten: Knoten, familie: number): Knoten {
  const kinder = knoten.kinder.flatMap((kind) => {
    const f = familieVon(kind.pfad)
    if (f === familie) return [kind]
    if (f !== null) return []
    const rest = nurFamilie(kind, familie)
    return rest.kinder.length || (!kind.kinder.length && familieImBaum(kind) === familie) ? [rest] : []
  })
  return { ...knoten, kinder }
}

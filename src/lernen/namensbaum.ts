// Eröffnungsbaum nach Lichess-Namen: aus einem Zugbaum wird ein Baum der Eröffnungsnamen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Regel: Ändert sich nach einem Zug der Name, den Lichess der Stellung gibt, entsteht ein
// neues Blatt unter dem bisherigen Namen. Stellungen ohne eigenen Namen erben den Namen
// davor, so wie Lichess es auch anzeigt. Ein Rücksprung auf einen Namen von weiter oben
// ändert nichts. Es erscheinen nur Namen, die im Zugbaum
// tatsächlich vorkommen.

import { Chess } from 'chess.js'
import { kurzeFen } from '../repertoire/typen'

/** Stellung (die ersten vier FEN-Felder) → Lichess-Name */
export type Namensliste = Record<string, string>

/** Jeder Zugbaum mit Zügen in SAN, etwa der Repertoire-Baum oder ein geklauter Baum */
export interface Zugknoten {
  san: string
  kinder: Zugknoten[]
}

export interface Namensknoten {
  /** voller Lichess-Name, etwa "Sicilian Defense: Najdorf Variation" */
  name: string
  /** kurze Bezeichnung unter dem Elternnamen, etwa "Najdorf Variation" */
  kurz: string
  /** Züge ab der Grundstellung bis zur ersten Stellung mit diesem Namen */
  pfad: string[]
  /** Anzahl der Linien (Blätter des Zugbaums), die durch diesen Namen laufen */
  linien: number
  kinder: Namensknoten[]
}

let geladen: Promise<Namensliste> | null = null

export const GRUNDSTELLUNG = new Chess().fen()
const brett = new Chess()

/**
 * Merkt sich, welche Stellung ein Zug ergibt. Einen Zug mit chess.js zu spielen ist
 * teuer, und der Baum wird nach jeder Antwort im Training neu gebaut. Mit dem Speicher
 * rechnet chess.js jede Stellung nur einmal, danach ist der Baum sofort da.
 * Ein leerer Eintrag steht für einen ungültigen Zug.
 */
const zugSpeicher = new Map<string, string>()
const MAX_ZUEGE = 200_000

/** Die volle FEN nach dem Zug, oder null, wenn der Zug in der Stellung nicht geht */
export function fenNach(fen: string, san: string): string | null {
  const schluessel = `${fen}|${san}`
  let ergebnis = zugSpeicher.get(schluessel)
  if (ergebnis === undefined) {
    try {
      brett.load(fen)
      brett.move(san)
      ergebnis = brett.fen()
    } catch {
      ergebnis = ''
    }
    // Damit der Speicher nicht endlos wächst, fängt er bei sehr vielen Stellungen neu an
    if (zugSpeicher.size >= MAX_ZUEGE) zugSpeicher.clear()
    zugSpeicher.set(schluessel, ergebnis)
  }
  return ergebnis || null
}

/** So lange darf ein Stück Rechnen dauern, damit die Seite dazwischen auf Eingaben reagiert */
const STUECK_MS = 12

/**
 * Rechnet alle Stellungen eines Zugbaums vor, damit `baueNamensbaum` sie danach nur
 * nachschlägt. Bei Tausenden Karten dauert das auf dem Handy über eine Sekunde, deshalb
 * geschieht es in Stücken. Sind die Stellungen schon bekannt, geht es ohne Pause durch.
 * Gibt false zurück, wenn `weiter` zwischendurch nein sagt.
 */
export async function stellungenVorrechnen(wurzel: Zugknoten, weiter: () => boolean): Promise<boolean> {
  const offen: [Zugknoten, string][] = [[wurzel, GRUNDSTELLUNG]]
  let ende = performance.now() + STUECK_MS
  for (let naechster = offen.pop(); naechster; naechster = offen.pop()) {
    const [knoten, fen] = naechster
    for (const kind of knoten.kinder) {
      const neueFen = fenNach(fen, kind.san)
      if (neueFen && kind.kinder.length) offen.push([kind, neueFen])
    }
    if (performance.now() < ende) continue
    await new Promise((fertig) => setTimeout(fertig))
    if (!weiter()) return false
    ende = performance.now() + STUECK_MS
  }
  return weiter()
}

/** Lädt die Lichess-Namensliste erst, wenn sie gebraucht wird */
export function ladeNamensliste(): Promise<Namensliste> {
  geladen ??= import('../daten/eroeffnungen.json').then((m) => m.default as Namensliste)
  return geladen
}

/**
 * Der Teil des Namens, der über den Elternnamen hinausgeht. Gehören beide zur selben
 * Eröffnung (gleicher Teil vor dem Doppelpunkt), fällt dieser Teil weg.
 */
export function kurzName(name: string, eltern: string): string {
  if (!eltern) return name
  if (name.startsWith(eltern)) {
    const rest = name.slice(eltern.length).replace(/^[:,]\s*/, '')
    if (rest) return rest
  }
  const [familie, ...rest] = name.split(': ')
  if (rest.length && eltern.split(': ')[0] === familie) return rest.join(': ')
  return name
}

/**
 * Baut den Namensbaum. Die Wurzel hat keinen Namen und trägt die obersten Eröffnungen.
 * `beiLinie` erfährt für jede ganze Linie, unter welchem Namen sie endet.
 */
export function baueNamensbaum<K extends Zugknoten>(
  wurzel: K,
  namen: Namensliste,
  beiLinie?: (linie: K[], name: Namensknoten) => void,
): Namensknoten {
  const oben: Namensknoten = { name: '', kurz: '', pfad: [], linien: 0, kinder: [] }

  const besuche = (knoten: K, fen: string, pfad: string[], aktuell: Namensknoten, kette: Namensknoten[], linie: K[]) => {
    for (const kind of knoten.kinder as K[]) {
      const neueFen = fenNach(fen, kind.san)
      if (!neueFen) continue
      const neuerPfad = [...pfad, kind.san]
      const name = namen[kurzeFen(neueFen)]
      let ziel = aktuell
      let neueKette = kette
      // Springt Lichess auf einen Namen von weiter oben zurück, etwa nach 3. d4 wieder
      // auf „Sicilian Defense“, bleibt die Linie unter dem genaueren Namen
      if (name && !kette.some((k) => k.name === name)) {
        // Gleicher Name unter demselben Eltern, etwa über eine Zugumstellung: zusammenlegen
        ziel = aktuell.kinder.find((k) => k.name === name) ?? neu(aktuell, name, neuerPfad)
        neueKette = [...kette, ziel]
      }
      if (kind.kinder.length) besuche(kind, neueFen, neuerPfad, ziel, neueKette, [...linie, kind])
      else {
        neueKette.forEach((k) => k.linien++)
        beiLinie?.([...linie, kind], ziel)
      }
    }
  }

  const neu = (eltern: Namensknoten, name: string, pfad: string[]): Namensknoten => {
    const knoten = { name, kurz: kurzName(name, eltern.name), pfad, linien: 0, kinder: [] }
    eltern.kinder.push(knoten)
    return knoten
  }

  besuche(wurzel, GRUNDSTELLUNG, [], oben, [oben], [])
  const sortiere = (k: Namensknoten) => {
    k.kinder.sort((a, b) => b.linien - a.linien)
    k.kinder.forEach(sortiere)
  }
  sortiere(oben)
  return oben
}

/** Der tiefste Name, dessen Pfad am Anfang der gezeigten Linie liegt */
export function aktuellerName(wurzel: Namensknoten, linie: string[]): Namensknoten | null {
  let treffer: Namensknoten | null = null
  const passt = (pfad: string[]) => pfad.length <= linie.length && pfad.every((z, i) => linie[i] === z)
  const suche = (k: Namensknoten) => {
    for (const kind of k.kinder) {
      if (passt(kind.pfad)) {
        treffer = kind
        suche(kind)
        return
      }
    }
  }
  suche(wurzel)
  return treffer
}

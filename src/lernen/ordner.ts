// Ordnet Lernkarten in Ordner: Farbe, darin Eröffnung, darin Variante
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Den Namen liefert die Karte selbst, wenn er wie bei Lichess aussieht, etwa
// "Sicilian Defense: Najdorf Variation". Karten ohne solchen Namen erben ihn von
// einer Karte derselben Linie. Sonst benennen die ersten Züge den Ordner.

import { nachVarianten } from '../training/sitzung'
import { kapitelVon } from '../repertoire/kapitel'
import type { Farbe, Lernkarte, Mappe, Repertoire } from '../repertoire/typen'
import { farbeText, t } from '../sprache/sprache.svelte'

export interface Ordner {
  /** eindeutiger Schlüssel, etwa "white|Sicilian Defense|Najdorf Variation" */
  schluessel: string
  name: string
  ebene: 'mappe' | 'repertoire' | 'kapitel' | 'farbe' | 'eroeffnung' | 'variante'
  /** Farbe der Karten, falls alle dieselbe haben */
  farbe?: Farbe
  /** Ordner in der Bibliothek, nur bei ebene "mappe" */
  mappeId?: string
  /** Repertoire, zu dem der Ordner gehört, auch bei Kapiteln, Eröffnungen und Varianten darin */
  repertoireId?: string
  /** Kapitel, nur bei ebene "kapitel", leer für "Ohne Kapitel" */
  kapitelId?: string
  /** alle Karten darin, auch die der Unterordner, nach Varianten geordnet */
  karten: Lernkarte[]
  unterordner: Ordner[]
}

/** Die Züge einer Karte samt Antwort */
const weg = (k: Lernkarte) => [...k.linie, k.san]

/** Schreibt Züge ab einem Halbzug lesbar, etwa "2. Nf3 Nc6" oder "1... e5 2. Nf3" */
function zuegeText(zuege: string[], ab: number): string {
  return zuege
    .map((san, j) => {
      const i = ab + j
      if (i % 2 === 0) return `${i / 2 + 1}. ${san}`
      return j === 0 ? `${(i + 1) / 2}... ${san}` : san
    })
    .join(' ')
}

/** Wörter und Namen, an denen man eine Eröffnung erkennt, auch ohne Doppelpunkt wie bei "Ruy Lopez" */
const EROEFFNUNGSWORT =
  /(Defen[cs]e|Opening|Gambit|Game|Attack|System|Variation|Partie|Verteidigung|Eröffnung|Ruy Lopez|Indian|Sicilian|French|Caro-Kann|Slav|Catalan|Benoni|Dutch|Gr(ü|ue|u)nfeld|English|R[ée]ti|Pirc|Alekhine|Scandinavian|Vienna|Scotch|Petrov|Philidor|Nimzo|Bogo|London|Colle|Trompowsky)/i

/** Nur Namen der Form "Eröffnung: Variante" oder bekannte Eröffnungen taugen als Ordner */
function lichessName(name: string | undefined): string | null {
  if (!name) return null
  if (/^Repertoire von /.test(name)) return null
  return name.includes(':') || EROEFFNUNGSWORT.test(name) ? name : null
}

/** Nachschlagewerk über alle Karten einer Farbe, Schlüssel ist jeweils eine Zugfolge ab der Grundstellung */
interface Verzeichnis {
  /** Name der Karte, die genau diese Züge hat */
  name: Map<string, string>
  /** Name der tiefsten benannten Karte, die mit diesen Zügen beginnt */
  tiefsterName: Map<string, { laenge: number; name: string }>
}

/** Alle Anfänge einer Zugfolge als Schlüssel, der kürzeste zuerst */
function anfaenge(zuege: string[]): string[] {
  let bisher = ''
  return zuege.map((san) => (bisher += `${san} `))
}

/**
 * Trägt jede Karte einmal unter allen Anfängen ihrer Linie ein. Danach genügt pro Karte
 * ein Nachschlagen. Jede mit jeder zu vergleichen dauert bei 1500 Karten zu lange.
 */
function verzeichnis(alle: Lernkarte[]): Verzeichnis {
  const v: Verzeichnis = { name: new Map(), tiefsterName: new Map() }
  for (const k of alle) {
    const w = weg(k)
    const name = lichessName(k.eroeffnung)
    const schluessel = anfaenge(w)
    for (const s of schluessel) {
      if (name && w.length > (v.tiefsterName.get(s)?.laenge ?? 0)) v.tiefsterName.set(s, { laenge: w.length, name })
    }
    const ganz = schluessel[schluessel.length - 1]
    if (name && !v.name.has(ganz)) v.name.set(ganz, name)
  }
  return v
}

/** Eröffnung und Variante einer Karte */
function einordnen(karte: Lernkarte, alle: Lernkarte[], v: Verzeichnis): [string, string] {
  let name = lichessName(karte.eroeffnung)
  const schluessel = anfaenge(weg(karte))
  const ganz = schluessel[schluessel.length - 1]
  if (!name) {
    // Von der tiefsten benannten Karte derselben Linie erben: erst dahinter suchen, dann davor
    name = v.tiefsterName.get(ganz)?.name ?? null
    for (let i = schluessel.length - 1; i >= 0 && !name; i--) name = v.name.get(schluessel[i]) ?? null
  }
  if (name) {
    const [eroeffnung, ...rest] = name.split(':')
    return [eroeffnung.trim(), rest.join(':').trim() || t('Hauptlinie', 'Main line')]
  }
  // Ohne Namen: der erste Zug ist die Eröffnung, die nächsten zwei die Variante.
  // Frühe Karten haben noch keine drei Züge. Sie folgen der ersten Linie, die sie
  // fortsetzt, und landen so im selben Ordner wie die späteren Karten dieser Variante.
  let w = weg(karte)
  for (let i = 0; i < alle.length && w.length < 3; i++) {
    const kw = weg(alle[i])
    if (kw.length > w.length && w.every((san, j) => kw[j] === san)) w = kw
  }
  const eroeffnung = zuegeText(w.slice(0, 1), 0)
  const variante = w.length > 1 ? zuegeText(w.slice(1, 3), 1) : t('Erster Zug', 'First move')
  return [eroeffnung, variante]
}

/** Baut den Ordnerbaum aus allen Karten */
export function kartenOrdner(karten: Lernkarte[]): Ordner[] {
  const geordnet = nachVarianten(karten)
  const farben: Ordner[] = []
  for (const farbe of ['white', 'black'] as Farbe[]) {
    const eigene = geordnet.filter((k) => k.farbe === farbe)
    if (!eigene.length) continue
    const farbOrdner: Ordner = {
      schluessel: farbe,
      name: farbeText(farbe),
      ebene: 'farbe',
      karten: eigene,
      unterordner: [],
    }
    const nachschlagen = verzeichnis(eigene)
    for (const karte of eigene) {
      const [eroeffnung, variante] = einordnen(karte, eigene, nachschlagen)
      let e = farbOrdner.unterordner.find((o) => o.name === eroeffnung)
      if (!e) {
        e = { schluessel: `${farbe}|${eroeffnung}`, name: eroeffnung, ebene: 'eroeffnung', karten: [], unterordner: [] }
        farbOrdner.unterordner.push(e)
      }
      e.karten.push(karte)
      let v = e.unterordner.find((o) => o.name === variante)
      if (!v) {
        v = { schluessel: `${e.schluessel}|${variante}`, name: variante, ebene: 'variante', karten: [], unterordner: [] }
        e.unterordner.push(v)
      }
      v.karten.push(karte)
    }
    farben.push(farbOrdner)
  }
  return farben
}

/** Eröffnungen und Varianten einer Kartenmenge, mit eindeutigem Schlüssel unter `praefix` */
function eroeffnungen(karten: Lernkarte[], praefix: string, repertoireId: string): Ordner[] {
  const umschluesseln = (o: Ordner): Ordner => ({
    ...o,
    schluessel: `${praefix}|${o.schluessel}`,
    repertoireId,
    unterordner: o.unterordner.map(umschluesseln),
  })
  return kartenOrdner(karten).flatMap((f) => f.unterordner.map(umschluesseln))
}

/**
 * Baut die Bibliothek als Ordnerbaum für das Training: Ordner, darin Repertoires,
 * darin Kapitel und darunter Eröffnungen und Varianten. Repertoires ohne Ordner
 * stehen oben. Karten vor dem ersten Kapitel oder außerhalb aller Kapitel stehen
 * unter "Ohne Kapitel".
 */
export function bibliotheksOrdner(mappen: Mappe[], repertoires: Repertoire[], alle: Lernkarte[]): Ordner[] {
  const nachId = new Map(alle.map((k) => [k.id, k]))
  const repOrdner = (r: Repertoire): Ordner => {
    const karten = nachVarianten(r.kartenIds.flatMap((id) => nachId.get(id) ?? []))
    const schluessel = `rep|${r.id}`
    let unterordner: Ordner[]
    if (!r.kapitel.length) unterordner = eroeffnungen(karten, schluessel, r.id)
    else {
      // Kapitel in der Reihenfolge, in der sie angelegt wurden
      const kapitel = r.kapitel
      const nachKapitel = new Map<string, Lernkarte[]>()
      for (const k of karten) {
        const id = kapitelVon(k, kapitel)?.id ?? ''
        const liste = nachKapitel.get(id)
        if (liste) liste.push(k)
        else nachKapitel.set(id, [k])
      }
      unterordner = [...kapitel.map((k) => ({ id: k.id, name: k.name })), { id: '', name: t('Ohne Kapitel', 'No chapter') }]
        .filter((k) => nachKapitel.get(k.id)?.length)
        .map((k) => {
          const kk = nachKapitel.get(k.id)!
          const sk = `${schluessel}|kap|${k.id}`
          return {
            schluessel: sk,
            name: k.name,
            ebene: 'kapitel' as const,
            farbe: r.farbe,
            repertoireId: r.id,
            kapitelId: k.id,
            karten: kk,
            unterordner: eroeffnungen(kk, sk, r.id),
          }
        })
    }
    return { schluessel, name: r.name, ebene: 'repertoire', farbe: r.farbe, repertoireId: r.id, karten, unterordner }
  }
  const sortiert = (liste: Repertoire[]) =>
    [...liste].sort((a, b) => (a.farbe !== b.farbe ? (a.farbe === 'white' ? -1 : 1) : a.name.localeCompare(b.name, 'de')))
  const ordner: Ordner[] = mappen.map((m) => {
    const reps = sortiert(repertoires.filter((r) => r.mappeId === m.id)).map(repOrdner)
    const karten = [...new Map(reps.flatMap((r) => r.karten).map((k) => [k.id, k])).values()]
    return { schluessel: `mappe|${m.id}`, name: m.name, ebene: 'mappe' as const, mappeId: m.id, karten: nachVarianten(karten), unterordner: reps }
  })
  return [...ordner, ...sortiert(repertoires.filter((r) => r.mappeId === null || !mappen.some((m) => m.id === r.mappeId))).map(repOrdner)]
}

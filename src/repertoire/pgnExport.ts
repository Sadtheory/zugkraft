// PGN-Export eines Repertoires: ein Kapitel pro Eröffnung, für Lichess-Studien und ChessBase
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Jede Linie des Zugbaums kommt in das Kapitel des Lichess-Namens, unter dem sie endet,
// wie im Eröffnungsbaum links. Abzweigungen innerhalb eines Kapitels werden Varianten.

import { baueNamensbaum, ladeNamensliste, type Namensknoten, type Namensliste, type Zugknoten } from '../lernen/namensbaum'
import type { Knoten } from './baum'
import type { Farbe } from './typen'
import { t } from '../sprache/sprache.svelte'

/** Ein Zug im Export, mit optionalem Kommentar */
export interface ExportKnoten extends Zugknoten {
  kinder: ExportKnoten[]
  kommentar?: string
}

export interface ExportAngaben {
  /** etwa "Repertoire von DrNykterstein" */
  titel: string
  farbe: Farbe
}

/** Höchstzahl Kapitel einer Lichess-Studie */
export const KAPITEL_JE_STUDIE = 64

interface Kapitel {
  name: string
  wurzel: ExportKnoten
}

/** Ordnet die Linien den Eröffnungsnamen zu. Reihenfolge wie im Eröffnungsbaum. */
export function kapitelBilden(wurzel: ExportKnoten, namen: Namensliste): Kapitel[] {
  const linien = new Map<Namensknoten, ExportKnoten[][]>()
  const baum = baueNamensbaum(wurzel, namen, (linie, name) => {
    if (!linien.has(name)) linien.set(name, [])
    linien.get(name)!.push(linie)
  })
  const kapitel: Kapitel[] = []
  const nimm = (k: Namensknoten) => {
    const eigene = linien.get(k)
    if (eigene) kapitel.push({ name: k.name || t('Weitere Linien', 'Other lines'), wurzel: zusammenlegen(eigene) })
    k.kinder.forEach(nimm)
  }
  nimm(baum)
  return kapitel
}

/** Legt Linien wieder zu einem Baum zusammen, die Reihenfolge der Züge bleibt erhalten */
function zusammenlegen(linien: ExportKnoten[][]): ExportKnoten {
  const wurzel: ExportKnoten = { san: '', kinder: [] }
  for (const linie of linien) {
    let k = wurzel
    for (const zug of linie) {
      let kind = k.kinder.find((c) => c.san === zug.san)
      if (!kind) k.kinder.push((kind = { san: zug.san, kommentar: zug.kommentar, kinder: [] }))
      k = kind
    }
  }
  return wurzel
}

/** Text eines Kommentars, ohne Zeichen, die PGN-Kommentare beenden */
function kommentarText(text: string): string {
  return `{ ${text.replace(/[{}]/g, '').trim()} }`
}

/** Schreibt die Züge ab einer Stellung, Nebenzüge als Varianten in Klammern */
function zugText(kinder: ExportKnoten[], halbzug: number, nummerNoetig: boolean): string[] {
  if (!kinder.length) return []
  const nummer = Math.floor(halbzug / 2) + 1
  const weiss = halbzug % 2 === 0
  const mitNummer = (san: string, noetig: boolean) => (weiss ? `${nummer}. ${san}` : noetig ? `${nummer}... ${san}` : san)
  const [haupt, ...neben] = kinder
  const teile = [mitNummer(haupt.san, nummerNoetig)]
  if (haupt.kommentar) teile.push(kommentarText(haupt.kommentar))
  for (const n of neben) {
    const variante = [mitNummer(n.san, true)]
    if (n.kommentar) variante.push(kommentarText(n.kommentar))
    variante.push(...zugText(n.kinder, halbzug + 1, !!n.kommentar))
    teile.push(`(${variante.join(' ')})`)
  }
  teile.push(...zugText(haupt.kinder, halbzug + 1, neben.length > 0 || !!haupt.kommentar))
  return teile
}

/** Bricht den Zugtext nach höchstens 80 Zeichen um, wie es viele Programme erwarten */
function umbrechen(teile: string[]): string {
  const zeilen: string[] = []
  let zeile = ''
  for (const wort of teile.join(' ').split(' ')) {
    if (zeile && zeile.length + wort.length + 1 > 80) {
      zeilen.push(zeile)
      zeile = wort
    } else zeile = zeile ? `${zeile} ${wort}` : wort
  }
  if (zeile) zeilen.push(zeile)
  return zeilen.join('\n')
}

const kopfWert = (wert: string) => wert.replace(/["\\]/g, '')

/** Erzeugt den ganzen PGN-Text, ein Kapitel nach dem anderen */
export function repertoireAlsPgn(wurzel: ExportKnoten, namen: Namensliste, angaben: ExportAngaben): string {
  return kapitelAlsPgn(wurzel, namen, angaben).join('\n')
}

/** PGN-Text je Kapitel, etwa um sie auf mehrere Lichess-Studien zu verteilen */
export function kapitelAlsPgn(wurzel: ExportKnoten, namen: Namensliste, angaben: ExportAngaben): string[] {
  return kapitelBilden(wurzel, namen)
    .map((k) => {
      const kopf = [
        ['Event', `${angaben.titel}: ${k.name}`],
        ['White', '?'],
        ['Black', '?'],
        ['Result', '*'],
        ['Opening', k.name],
        // Lichess nimmt diesen Namen für das Kapitel einer Studie
        ['ChapterName', k.name],
        ['Annotator', 'Zugkraft'],
        ['Orientation', angaben.farbe],
      ]
        .map(([schluessel, wert]) => `[${schluessel} "${kopfWert(wert)}"]`)
        .join('\n')
      return `${kopf}\n\n${umbrechen([...zugText(k.wurzel.kinder, 0, false), '*'])}\n`
    })
}

/** Dateiname ohne Zeichen, die Windows nicht mag */
export function pgnDateiname(titel: string, farbe: Farbe): string {
  // Umlaute und ß werden umschrieben, damit der Name überall lesbar bleibt
  const umschrift: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }
  const sauber = titel
    .toLowerCase()
    .replace(/[äöüß]/g, (z) => umschrift[z])
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
  const farbname = farbe === 'white' ? 'weiss' : 'schwarz'
  // Heißt das Repertoire schon nach seiner Farbe, etwa "Weiß", kommt sie nicht doppelt vor
  return sauber.split('-').includes(farbname) ? `zugkraft-${sauber}.pgn` : `zugkraft-${sauber}-${farbname}.pgn`
}

/** Macht aus dem eigenen Repertoire-Baum einen Exportbaum, mit den Kommentaren der Karten */
export function ausRepertoireBaum(knoten: Knoten): ExportKnoten {
  return { san: knoten.san, kommentar: knoten.karte?.kommentar, kinder: knoten.kinder.map(ausRepertoireBaum) }
}

/** Lädt die Namen, schreibt die PGN-Datei und startet den Download. Gibt die Zahl der Kapitel zurück. */
export async function repertoireExportieren(wurzel: ExportKnoten, angaben: ExportAngaben): Promise<number> {
  const namen = await ladeNamensliste()
  const text = repertoireAlsPgn(wurzel, namen, angaben)
  pgnHerunterladen(text, pgnDateiname(angaben.titel, angaben.farbe))
  return kapitelBilden(wurzel, namen).length
}

/** Rückmeldung nach dem Export, mit Hinweis auf die Grenze einer Lichess-Studie */
export function kapitelMeldung(kapitel: number): string {
  const text = t(
    `PGN mit ${kapitel} ${kapitel === 1 ? 'Kapitel' : 'Kapiteln'} heruntergeladen.`,
    `PGN with ${kapitel} ${kapitel === 1 ? 'chapter' : 'chapters'} downloaded.`,
  )
  return kapitel > KAPITEL_JE_STUDIE
    ? t(
        `${text} Eine Lichess-Studie fasst höchstens ${KAPITEL_JE_STUDIE} Kapitel, der Rest braucht eine zweite Studie.`,
        `${text} A Lichess study holds at most ${KAPITEL_JE_STUDIE} chapters, the rest needs a second study.`,
      )
    : t(
        `${text} In Lichess: Studie öffnen, „Kapitel hinzufügen“, PGN einfügen. In ChessBase: Datei öffnen.`,
        `${text} In Lichess: open a study, “Add chapter”, paste the PGN. In ChessBase: open the file.`,
      )
}

/** Startet den Download einer PGN-Datei im Browser */
export function pgnHerunterladen(text: string, dateiname: string): void {
  const blob = new Blob([text], { type: 'application/x-chess-pgn' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = dateiname
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// PGN-Parser mit Varianten und Kommentaren, für Lichess-Studien und eigene PGN-Dateien
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// chess.js liest nur die Hauptvariante. Für ein Repertoire braucht es aber den
// ganzen Baum: jede Variante in Klammern ist eine weitere Linie.

import { Chess, DEFAULT_POSITION } from 'chess.js'
import { neueKarte } from '../srs/scheduler'
import { t as uebersetzt } from '../sprache/sprache.svelte'
import { kurzeFen, type Farbe, type Lernkarte } from './typen'
import type { Namensliste } from '../lernen/namensbaum'

/** Ein Knoten im Zugbaum einer PGN-Partie */
export interface PgnKnoten {
  /** Zug in SAN, leer bei der Wurzel */
  san: string
  /** FEN nach dem Zug, bei der Wurzel die Startstellung */
  fen: string
  /** Züge von der Grundstellung bis einschließlich dieses Zugs */
  pfad: string[]
  kinder: PgnKnoten[]
  kommentar?: string
  eltern?: PgnKnoten
}

/** Eine Partie oder ein Studienkapitel */
export interface PgnPartie {
  kopf: Record<string, string>
  wurzel: PgnKnoten
  /** Probleme beim Lesen, etwa illegale Züge. Betroffene Varianten fehlen im Baum. */
  fehler: string[]
  /** true, wenn die Partie nicht in der Grundstellung beginnt und deshalb nicht nutzbar ist */
  eigeneStartstellung: boolean
}

type Token =
  | { art: 'kopf'; name: string; wert: string }
  | { art: 'kommentar'; text: string }
  | { art: 'auf' }
  | { art: 'zu' }
  | { art: 'ergebnis' }
  | { art: 'zug'; san: string }

const KOPF = /\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]/y
const ERGEBNIS = /^(1-0|0-1|1\/2-1\/2|\*)$/
const ZUGNUMMER = /^(\d+[.…]*|[.…]+)$/
/** Zeichen ohne Zug: Bewertungen wie "+-", "±" oder "=", "N" für eine Neuerung, "e.p." für en passant */
const ANMERKUNG = /^([-+=/~]*[+=~][-+=/~]*|[±∓⩲⩱∞⇄⇆→↑○⟳□⊕△▽⌓]+|N|TN|D|RR|e\.?p\.?)$/
/** Dieselben Zeichen direkt am Zug, etwa "Nf3!?", "Nf3+-" oder "exd6e.p." */
const ANHANG = /([!?±∓⩲⩱∞⇄⇆→↑○⟳□⊕△▽⌓]|\+-|-\+|\+\/[-=]|[-=]\/\+|\+=|=\+?|e\.?p\.?)+$/

/** Zerlegt PGN-Text in Token */
function zerlege(text: string): Token[] {
  const token: Token[] = []
  let i = 0
  while (i < text.length) {
    const z = text[i]
    if (/\s/.test(z)) {
      i++
    } else if (z === '[') {
      KOPF.lastIndex = i
      const treffer = KOPF.exec(text)
      if (treffer) {
        token.push({ art: 'kopf', name: treffer[1], wert: treffer[2].replace(/\\(.)/g, '$1') })
        i = KOPF.lastIndex
      } else {
        // Kaputter Kopf: bis zum Zeilenende überspringen
        const ende = text.indexOf('\n', i)
        i = ende < 0 ? text.length : ende
      }
    } else if (z === '{') {
      const ende = text.indexOf('}', i)
      const roh = text.slice(i + 1, ende < 0 ? text.length : ende)
      // Lichess-Befehle wie [%cal ...] oder [%clk ...] gehören nicht zum Text
      const sauber = roh.replace(/\[%[^\]]*\]/g, '').replace(/\s+/g, ' ').trim()
      if (sauber) token.push({ art: 'kommentar', text: sauber })
      i = ende < 0 ? text.length : ende + 1
    } else if (z === ';' || (z === '%' && (i === 0 || text[i - 1] === '\n'))) {
      const ende = text.indexOf('\n', i)
      i = ende < 0 ? text.length : ende
    } else if (z === '(') {
      token.push({ art: 'auf' })
      i++
    } else if (z === ')') {
      token.push({ art: 'zu' })
      i++
    } else {
      let ende = i
      while (ende < text.length && !/[\s(){}[\];]/.test(text[ende])) ende++
      if (ende === i) ende++
      let wort = text.slice(i, ende)
      i = ende
      if (ERGEBNIS.test(wort)) {
        token.push({ art: 'ergebnis' })
        continue
      }
      if (wort.startsWith('$')) continue
      // Zugnummer direkt am Zug, etwa "1.e4" oder "12...Nf6"
      wort = wort.replace(/^\d+[.…]+/, '')
      if (!wort || ZUGNUMMER.test(wort) || ANMERKUNG.test(wort)) continue
      wort = wort.replace(ANHANG, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O')
      if (wort) token.push({ art: 'zug', san: wort })
    }
  }
  return token
}

/** Teilt die Token an den Partiegrenzen auf */
function teileInPartien(token: Token[]): Token[][] {
  const partien: Token[][] = []
  let aktuell: Token[] = []
  let zuegeGesehen = false
  /** offene Klammern: Ein Ergebnis in einer Variante beendet nicht die Partie */
  let klammern = 0
  for (const t of token) {
    if (t.art === 'kopf' && zuegeGesehen) {
      partien.push(aktuell)
      aktuell = []
      zuegeGesehen = false
      klammern = 0
    }
    if (t.art === 'auf') klammern++
    else if (t.art === 'zu') klammern = Math.max(0, klammern - 1)
    else if (t.art === 'ergebnis' && klammern) continue
    aktuell.push(t)
    if (t.art === 'ergebnis') {
      partien.push(aktuell)
      aktuell = []
      zuegeGesehen = false
    } else if (t.art !== 'kopf') {
      zuegeGesehen = true
    }
  }
  if (aktuell.some((t) => t.art !== 'kopf')) partien.push(aktuell)
  return partien
}

/** Baut aus den Token einer Partie den Zugbaum */
function bauePartie(token: Token[]): PgnPartie {
  const kopf: Record<string, string> = {}
  for (const t of token) if (t.art === 'kopf') kopf[t.name] = t.wert

  const startFen = kopf.FEN?.trim() || DEFAULT_POSITION
  const eigeneStartstellung = kurzeFen(startFen) !== kurzeFen(DEFAULT_POSITION)
  const wurzel: PgnKnoten = { san: '', fen: DEFAULT_POSITION, pfad: [], kinder: [] }
  const partie: PgnPartie = { kopf, wurzel, fehler: [], eigeneStartstellung }
  if (eigeneStartstellung) return partie

  // aktuell === null heißt: Diese Variante ist kaputt, ihre Züge werden übergangen
  let aktuell: PgnKnoten | null = wurzel
  // Stellung vor dem Zug, der gerade unlesbar war. Varianten direkt dahinter ersetzen
  // diesen Zug und sind deshalb trotzdem brauchbar.
  let vorFehler: PgnKnoten | null = null
  const stapel: { aktuell: PgnKnoten | null; vorFehler: PgnKnoten | null }[] = []

  for (const t of token) {
    if (t.art === 'zug') {
      if (!aktuell) {
        vorFehler = null
        continue
      }
      const brett: Chess = new Chess(aktuell.fen)
      let san: string
      try {
        san = brett.move(t.san).san
      } catch {
        const wo = aktuell.pfad.length ? uebersetzt(`nach ${zugText(aktuell.pfad)}`, `after ${zugText(aktuell.pfad)}`) : uebersetzt('am Anfang', 'at the start')
        partie.fehler.push(
          uebersetzt(
            `${t.san} ${wo} ist nicht legal. Diese Variante wurde ab hier übersprungen.`,
            `${t.san} ${wo} is not legal. This variation was skipped from here.`,
          ),
        )
        vorFehler = aktuell
        aktuell = null
        continue
      }
      let kind: PgnKnoten | undefined = aktuell.kinder.find((k) => k.san === san)
      if (!kind) {
        kind = { san, fen: brett.fen(), pfad: [...aktuell.pfad, san], kinder: [], eltern: aktuell }
        aktuell.kinder.push(kind)
      }
      aktuell = kind
    } else if (t.art === 'auf') {
      stapel.push({ aktuell, vorFehler })
      // Eine Variante ersetzt den letzten Zug, beginnt also bei dessen Vorgänger
      aktuell = aktuell ? (aktuell.eltern ?? null) : vorFehler
      vorFehler = null
    } else if (t.art === 'zu') {
      const davor = stapel.pop()
      if (davor) ({ aktuell, vorFehler } = davor)
    } else if (t.art === 'kommentar' && aktuell && aktuell !== wurzel) {
      aktuell.kommentar = aktuell.kommentar ? `${aktuell.kommentar} ${t.text}` : t.text
    }
  }
  return partie
}

/** Liest einen PGN-Text mit einer oder mehreren Partien */
export function lesePgn(text: string): PgnPartie[] {
  return teileInPartien(zerlege(text.replace(/^﻿/, '')))
    .map(bauePartie)
    .filter((p) => p.wurzel.kinder.length > 0 || p.eigeneStartstellung || p.fehler.length > 0)
}

/** Schreibt eine Linie mit Zugnummern, etwa "1. e4 c5 2. Nf3" */
export function zugText(pfad: string[]): string {
  return pfad.map((san, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san)).join(' ')
}

/** Wie zugText, zeigt bei langen Linien aber nur die letzten Halbzüge, etwa "… 26. Rxc3 Qxc3" */
export function zugTextKurz(pfad: string[], max = 8): string {
  if (pfad.length <= max) return zugText(pfad)
  const start = pfad.length - max
  const teile = pfad.slice(start).map((san, j) => {
    const i = start + j
    if (i % 2 === 0) return `${i / 2 + 1}. ${san}`
    return j === 0 ? `${Math.floor(i / 2) + 1}... ${san}` : san
  })
  return `… ${teile.join(' ')}`
}

/** Name einer Partie oder eines Studienkapitels für die Anzeige */
/** Platzhalter, die in PGN-Köpfen für "kein Name" stehen, etwa "?", "N/A" oder "NN" */
const PLATZHALTER = /^(\?+|n\s*\/\s*a|n\.?\s?a\.?|n\.?\s?n\.?|-+|–|—|\*|unknown|unbekannt|none)$/i

/** Trägt ein Kopf einen echten Wert, keinen leeren und keinen Platzhalter? */
export function gesetzt(wert?: string): wert is string {
  return !!wert && wert.trim() !== '' && !PLATZHALTER.test(wert.trim())
}

export function partieName(partie: PgnPartie, nummer: number, ohneEvent = false): string {
  const { ChapterName, Event, Opening, White, Black } = partie.kopf
  if (gesetzt(ChapterName)) return ChapterName
  // Lichess schreibt "Studienname: Kapitelname" ins Event
  if (!ohneEvent && gesetzt(Event)) return Event.includes(': ') ? Event.slice(Event.indexOf(': ') + 2) : Event
  // Repertoire-Dateien aus ChessBase tragen den Titel unter "White" und "Black",
  // etwa "Abtauschvariante" und "7.Lc4 & 12.Dd2 Teil 1". Daraus wird "Weiß: Schwarz".
  if (gesetzt(White) && gesetzt(Black)) return `${White.trim()}: ${Black.trim()}`
  if (gesetzt(White)) return White.trim()
  if (gesetzt(Opening)) return Opening
  return `Partie ${nummer}`
}

/**
 * Hat eine Datei echte Kapitel? Dafür braucht es mindestens zwei Partien, die einen
 * eigenen Namen tragen. Haben alle Partien dasselbe Event, etwa den Namen der Datei,
 * ist das kein Kapitelname, und der Name kommt aus den übrigen Köpfen.
 */
export function kapitelNamen(partien: PgnPartie[]): { name: string; benannt: boolean }[] {
  const events = new Set(partien.map((p) => p.kopf.Event ?? ''))
  const ohneEvent = partien.length > 1 && events.size === 1 && !partien.some((p) => p.kopf.ChapterName)
  return partien.map((p, i) => {
    const name = partieName(p, i + 1, ohneEvent)
    return { name, benannt: name !== `Partie ${i + 1}` }
  })
}

/**
 * Der Lichess-Name am Ende der Hauptlinie: der Name der letzten Stellung, die bei
 * Lichess einen eigenen Namen hat. Dient als Kapitelname für Partien ohne Namen.
 */
export function lichessNameDerHauptlinie(partie: PgnPartie, namen: Namensliste): string | undefined {
  let name: string | undefined
  let knoten = partie.wurzel
  while (knoten.kinder.length) {
    knoten = knoten.kinder[0]
    name = namen[kurzeFen(knoten.fen)] ?? name
  }
  return name
}

/** Die Hauptlinie einer Partie: von der Wurzel immer dem ersten Zug folgen */
export function hauptlinie(partie: PgnPartie): string[] {
  let knoten = partie.wurzel
  while (knoten.kinder.length) knoten = knoten.kinder[0]
  return [...knoten.pfad]
}

/** Farbe aus dem Orientation-Kopf von Lichess-Studien, sonst Weiß */
export function vermuteteFarbe(partie: PgnPartie): Farbe {
  return partie.kopf.Orientation?.toLowerCase() === 'black' ? 'black' : 'white'
}

/** Alle Knoten in Tiefensuche, Hauptvariante zuerst */
function alleKnoten(wurzel: PgnKnoten): PgnKnoten[] {
  const liste: PgnKnoten[] = []
  const besuche = (k: PgnKnoten) => {
    liste.push(k)
    k.kinder.forEach(besuche)
  }
  wurzel.kinder.forEach(besuche)
  return liste
}

export function anzahlLinien(wurzel: PgnKnoten): number {
  return alleKnoten(wurzel).filter((k) => k.kinder.length === 0).length
}

export interface KartenAusPartie {
  karten: Lernkarte[]
  /** Stellungen, in denen die PGN mehrere eigene Züge enthält. Übernommen wurde der erste. */
  mehrdeutig: { linie: string[]; genommen: string; verworfen: string }[]
}

/**
 * Macht aus dem Zugbaum Lernkarten: eine Karte pro eigenem Zug.
 * Steht in derselben Stellung mehr als ein eigener Zug (etwa als Nebenvariante),
 * gilt der erste, also meist der Zug der Hauptvariante.
 */
export function kartenAusPartie(partie: PgnPartie, farbe: Farbe, eroeffnung?: string, namen?: Namensliste): KartenAusPartie {
  const eigene = farbe === 'white' ? 'w' : 'b'
  const nachStellung = new Map<string, Lernkarte>()
  const mehrdeutig: KartenAusPartie['mehrdeutig'] = []

  // Tiefensuche, Hauptvariante zuerst. Hinter einem verworfenen eigenen Zug geht es
  // nicht weiter, sonst entstünden Karten für eine Linie, die man gar nicht spielt.
  // Mit Namensliste bekommt jede Karte den Lichess-Namen der Stellung nach ihrem Zug.
  // Stellungen ohne eigenen Namen erben den letzten Namen davor, wie bei Lichess.
  const besuche = (knoten: PgnKnoten, bisher?: string) => {
    const name = namen?.[kurzeFen(knoten.fen)] ?? bisher
    const vorher = knoten.eltern!
    // Das zweite FEN-Feld sagt, wer am Zug ist
    if (vorher.fen.split(' ')[1] === eigene) {
      const stellung = kurzeFen(vorher.fen)
      const vorhanden = nachStellung.get(stellung)
      if (vorhanden && vorhanden.san !== knoten.san) {
        mehrdeutig.push({ linie: vorher.pfad, genommen: vorhanden.san, verworfen: knoten.san })
        return
      }
      if (!vorhanden) {
        // Linie kopieren: Der Baum kann in einem Svelte-Zustand stecken, und dessen
        // Proxys lassen sich nicht in IndexedDB speichern
        const karte = neueKarte({ farbe, stellung, san: knoten.san, linie: [...vorher.pfad], quelle: 'pgn', eroeffnung: name ?? eroeffnung })
        if (knoten.kommentar) karte.kommentar = knoten.kommentar
        nachStellung.set(stellung, karte)
      }
    }
    knoten.kinder.forEach((k) => besuche(k, name))
  }
  partie.wurzel.kinder.forEach((k) => besuche(k))
  return { karten: [...nachStellung.values()], mehrdeutig }
}

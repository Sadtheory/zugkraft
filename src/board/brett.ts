// Verbindet das chessground-Brett mit der Spiellogik aus chess.js
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { Chess, type Move, type Square } from 'chess.js'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import type { Key } from 'chessground/types'
import type { DrawShape } from 'chessground/draw'

import 'chessground/assets/chessground.base.css'
// Kein Brett-Thema von chessground, die Farben kommen aus style.css (dunkles Design)
import 'chessground/assets/chessground.cburnett.css'
import { zielfelder } from './zielfelder'

export interface BrettOptionen {
  orientierung?: 'white' | 'black'
  /** wird nach jedem legalen Zug des Nutzers aufgerufen */
  nachZug?: (zug: Move, brett: Brett) => void
  /** wird nach jeder Änderung der Stellung aufgerufen, auch nach Zurücknehmen */
  beiAenderung?: (brett: Brett) => void
}

function warte(ms: number): Promise<void> {
  return new Promise((fertig) => setTimeout(fertig, ms))
}

export class Brett {
  readonly partie = new Chess()
  private readonly cg: Api
  private readonly optionen: BrettOptionen
  /** gesperrt: keine Züge vom Nutzer, etwa während eine Linie vorgespielt wird */
  private gesperrt = false
  /** zählt Vorspiel-Läufe hoch, damit ein neuer Lauf einen alten abbricht */
  private lauf = 0
  /** Pfeile aus Training und Auswertung */
  private pfeile: DrawShape[] = []
  /** eigener Pfeil der Engine, liegt über den anderen und gilt nur für eine Stellung */
  private enginePfeil: DrawShape | null = null
  private engineFen = ''
  /** true, solange die Züge ab der Grundstellung gespielt wurden (nicht nach setzeFen) */
  vomStart = true
  /** grün markierte Zielfelder als Hinweis, gültig nur in der Stellung `fen` */
  private hinweis: { fen: string; felder: string[] } | null = null

  constructor(element: HTMLElement, optionen: BrettOptionen = {}) {
    this.optionen = optionen
    this.cg = Chessground(element, {
      orientation: optionen.orientierung ?? 'white',
      movable: { free: false, showDests: true },
      events: { move: (von, nach) => this.zugVomNutzer(von, nach) },
    })
    // chessground merkt sich die Lage des Bretts und misst sie nur bei Scrollen oder
    // Größenänderung neu. Rückt das Brett, etwa wenn im Training die Statuszeile
    // darüber erscheint, träfe ein Klick sonst das falsche Feld. Darum vor jedem
    // Klick oder Tipp neu messen.
    const neuMessen = () => this.cg.state.dom.bounds.clear()
    for (const art of ['mousedown', 'touchstart'] as const) {
      element.addEventListener(art, neuMessen, { capture: true, passive: true })
    }
    this.aktualisieren()
  }

  /** Legale Zielfelder für jedes Startfeld, so wie chessground sie erwartet */
  private ziele(): Map<Key, Key[]> {
    const ziele = new Map<Key, Key[]>()
    for (const zug of this.partie.moves({ verbose: true })) {
      const liste = ziele.get(zug.from) ?? []
      liste.push(zug.to)
      ziele.set(zug.from, liste)
    }
    return ziele
  }

  private zugVomNutzer(von: Key, nach: Key): void {
    // Umwandlung vorerst immer in eine Dame
    const zug = this.partie.move({ from: von as Square, to: nach as Square, promotion: 'q' })
    this.pfeile = []
    this.aktualisieren()
    this.optionen.nachZug?.(zug, this)
  }

  /**
   * Spielt einen Zug in SAN, wenn er in der Stellung legal und das Brett frei ist,
   * etwa nach einem Klick im Explorer. Gibt zurück, ob der Zug gespielt wurde.
   */
  spieleZugWennMoeglich(san: string): boolean {
    if (this.gesperrt) return false
    try {
      this.partie.move(san)
    } catch {
      return false
    }
    this.pfeile = []
    this.aktualisieren()
    return true
  }

  /** true, wenn das Brett gerade keine Züge annimmt */
  get istGesperrt(): boolean {
    return this.gesperrt
  }

  /** Spielt einen Zug in SAN, etwa die Antwort des Gegners im Training */
  spieleSan(san: string): Move {
    const zug = this.partie.move(san)
    this.aktualisieren()
    return zug
  }

  /** Nimmt den letzten Zug zurück, etwa nach einer falschen Antwort */
  zurueck(): void {
    this.partie.undo()
    // Pfeile gehörten zur alten Stellung
    this.pfeile = []
    this.aktualisieren()
  }

  /** Setzt das Brett auf eine Stellung */
  setzeFen(fen: string): void {
    this.partie.load(fen)
    this.vomStart = false
    this.aktualisieren()
  }

  /** Zurück zur Grundstellung */
  neu(): void {
    this.partie.reset()
    this.vomStart = true
    this.pfeile = []
    this.aktualisieren()
  }

  /** Dreht das Brett, sodass die gegebene Farbe unten steht */
  setzeOrientierung(farbe: 'white' | 'black'): void {
    this.cg.set({ orientation: farbe })
  }

  /** Dreht das Brett um */
  drehen(): void {
    this.cg.toggleOrientation()
  }

  /** Erlaubt oder verbietet Züge vom Nutzer */
  sperren(gesperrt: boolean): void {
    this.gesperrt = gesperrt
    this.aktualisieren()
  }

  /**
   * Stellt die Grundstellung auf und spielt eine Linie Zug für Zug vor.
   * Während des Vorspielens ist das Brett gesperrt.
   * Mit `fortsetzen` bleibt eine Stellung stehen, die schon der Anfang der Linie ist,
   * dann kommen nur die fehlenden Züge dazu, etwa bei der nächsten Karte derselben Variante.
   * Gibt false zurück, wenn ein neuerer Lauf diesen abgebrochen hat.
   */
  async spieleLinie(linie: string[], orientierung: 'white' | 'black', pause = 300, fortsetzen = false): Promise<boolean> {
    const meinLauf = ++this.lauf
    this.gesperrt = true
    const bisher = this.partie.history()
    const passt = fortsetzen && this.vomStart && bisher.length > 0 && bisher.length <= linie.length && bisher.every((san, i) => linie[i] === san)
    if (!passt) {
      this.partie.reset()
      this.vomStart = true
    }
    this.pfeile = []
    this.setzeOrientierung(orientierung)
    this.aktualisieren()
    for (const san of linie.slice(passt ? bisher.length : 0)) {
      await warte(pause)
      if (meinLauf !== this.lauf) return false
      this.partie.move(san)
      this.aktualisieren()
    }
    await warte(pause)
    if (meinLauf !== this.lauf) return false
    this.gesperrt = false
    this.aktualisieren()
    return true
  }

  /** Stellt eine Linie ohne Animation auf, etwa beim Klick in den Repertoirebaum */
  setzeLinie(linie: string[], orientierung?: 'white' | 'black'): void {
    this.lauf++
    this.gesperrt = false
    this.partie.reset()
    this.vomStart = true
    for (const san of linie) this.partie.move(san)
    this.pfeile = []
    if (orientierung) this.setzeOrientierung(orientierung)
    this.aktualisieren()
  }

  /** Bricht ein laufendes Vorspielen ab */
  abbrechen(): void {
    this.lauf++
    this.gesperrt = false
    this.aktualisieren()
  }

  /**
   * Zeichnet Pfeile für Züge in SAN in der aktuellen Stellung.
   * Grün für den empfohlenen Zug, rot für den gespielten Fehler.
   */
  zeigePfeile(pfeile: { san: string; farbe: 'green' | 'red' }[]): void {
    const formen: DrawShape[] = []
    for (const pfeil of pfeile) {
      const zug = this.partie.moves({ verbose: true }).find((z) => z.san === pfeil.san)
      if (zug) formen.push({ orig: zug.from, dest: zug.to, brush: pfeil.farbe })
    }
    this.pfeile = formen
    this.formenZeigen()
  }

  /**
   * Zeigt den besten Zug der Engine (UCI, etwa "e2e4") als blauen Pfeil.
   * Der Pfeil gehört zur Stellung `fen` und verschwindet, sobald sie sich ändert.
   */
  zeigeEnginePfeil(uci: string | null, fen: string): void {
    if (uci && fen !== this.partie.fen()) return
    this.enginePfeil = uci ? { orig: uci.slice(0, 2) as Key, dest: uci.slice(2, 4) as Key, brush: 'blue' } : null
    this.engineFen = fen
    this.formenZeigen()
  }

  /**
   * Hinweis im Training: markiert nur die Zielfelder des Zugs grün, bei einer
   * Rochade die von König und Turm. Die Markierung gilt nur für diese Stellung.
   */
  zeigeZielfelder(san: string | null): void {
    this.hinweis = san ? { fen: this.partie.fen(), felder: zielfelder(this.partie.fen(), san) } : null
    this.formenZeigen()
  }

  private formenZeigen(): void {
    this.cg.setAutoShapes(this.enginePfeil ? [...this.pfeile, this.enginePfeil] : this.pfeile)
    // Ein Hinweis für eine andere Stellung ist veraltet
    if (this.hinweis && this.hinweis.fen !== this.partie.fen()) this.hinweis = null
    this.cg.set({ highlight: { custom: new Map((this.hinweis?.felder ?? []).map((f) => [f as Key, 'hinweis'])) } })
  }

  private aktualisieren(): void {
    const amZug = this.partie.turn() === 'w' ? 'white' : 'black'
    const letzter = this.partie.history({ verbose: true }).at(-1)
    this.cg.set({
      fen: this.partie.fen(),
      turnColor: amZug,
      check: this.partie.inCheck(),
      lastMove: letzter ? [letzter.from, letzter.to] : undefined,
      movable: { color: this.gesperrt ? undefined : amZug, dests: this.gesperrt ? new Map() : this.ziele() },
    })
    // Ein Engine-Pfeil für eine andere Stellung ist veraltet
    if (this.enginePfeil && this.engineFen !== this.partie.fen()) this.enginePfeil = null
    this.formenZeigen()
    this.optionen.beiAenderung?.(this)
  }
}

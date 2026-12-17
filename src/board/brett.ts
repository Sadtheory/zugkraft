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

export interface BrettOptionen {
  orientierung?: 'white' | 'black'
  /** wird nach jedem legalen Zug des Nutzers aufgerufen */
  nachZug?: (zug: Move, brett: Brett) => void
  /** wird nach jeder Änderung der Stellung aufgerufen, auch nach Zurücknehmen */
  beiAenderung?: (brett: Brett) => void
}

export class Brett {
  readonly partie = new Chess()
  private readonly cg: Api
  private readonly optionen: BrettOptionen

  constructor(element: HTMLElement, optionen: BrettOptionen = {}) {
    this.optionen = optionen
    this.cg = Chessground(element, {
      orientation: optionen.orientierung ?? 'white',
      movable: { free: false, showDests: true },
      events: { move: (von, nach) => this.zugVomNutzer(von, nach) },
    })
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
    this.cg.setAutoShapes([])
    this.aktualisieren()
    this.optionen.nachZug?.(zug, this)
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
    this.aktualisieren()
  }

  /** Setzt das Brett auf eine Stellung */
  setzeFen(fen: string): void {
    this.partie.load(fen)
    this.aktualisieren()
  }

  /** Zurück zur Grundstellung */
  neu(): void {
    this.partie.reset()
    this.cg.setAutoShapes([])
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
    this.cg.setAutoShapes(formen)
  }

  private aktualisieren(): void {
    const amZug = this.partie.turn() === 'w' ? 'white' : 'black'
    const letzter = this.partie.history({ verbose: true }).at(-1)
    this.cg.set({
      fen: this.partie.fen(),
      turnColor: amZug,
      check: this.partie.inCheck(),
      lastMove: letzter ? [letzter.from, letzter.to] : undefined,
      movable: { color: amZug, dests: this.ziele() },
    })
    this.optionen.beiAenderung?.(this)
  }
}

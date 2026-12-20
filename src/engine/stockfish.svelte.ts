// Stockfish 19 im Browser: läuft in einem Web Worker auf dem Gerät des Nutzers
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Die Engine spricht UCI über postMessage. Diese Klasse startet sie bei Bedarf,
// analysiert immer nur die zuletzt gewünschte Stellung und liefert die besten
// Linien in SAN mit einer Bewertung aus Sicht von Weiß.

import { Chess } from 'chess.js'
import { gebiet, t } from '../sprache/sprache.svelte'

const ENGINE_URL = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`
const SPEICHER_AN = 'zugkraft.engine.an'
/** so viele beste Züge zeigt die Engine gleichzeitig */
const LINIEN = 3
/** Suchtiefe, danach hält die Engine an und schont Akku und Lüfter */
export const MAX_TIEFE = 24

export interface Bewertung {
  /** Centipawns aus Sicht von Weiß, gesetzt wenn kein Matt in Sicht ist */
  cp?: number
  /** Matt in so vielen Zügen, positiv: Weiß setzt matt, negativ: Schwarz setzt matt */
  matt?: number
}

export interface EngineLinie {
  bewertung: Bewertung
  /** Züge in SAN ab der analysierten Stellung */
  zuege: string[]
  /** erster Zug in UCI, etwa "e2e4", für den Pfeil auf dem Brett */
  uci: string
}

export type EngineZustand = 'aus' | 'laedt' | 'bereit' | 'fehler'

class Engine {
  /** Regler: soll die Engine laufen? Wird im Browser gespeichert. */
  an = $state(false)
  zustand = $state<EngineZustand>('aus')
  /** analysierte Stellung (volle FEN) */
  fen = $state<string | null>(null)
  tiefe = $state(0)
  linien = $state.raw<EngineLinie[]>([])
  /** true, solange die Engine pausiert, etwa während des Trainings */
  pausiert = $state(false)
  fehler = $state<string | null>(null)
  /** true, wenn die analysierte Stellung Matt oder Remis ist */
  partieVorbei = $state(false)

  private worker: Worker | null = null
  /** läuft gerade eine Suche, auf deren "bestmove" wir warten? */
  private sucht = false
  /** wurde die laufende Suche mit "stop" abgebrochen? */
  private stopGesendet = false
  /** Stellung, die als Nächstes analysiert werden soll */
  private wunsch: string | null = null
  private bereitVersprechen: Promise<void> | null = null
  private zwischenlinien: EngineLinie[] = []

  constructor() {
    if (typeof localStorage !== 'undefined') this.an = localStorage.getItem(SPEICHER_AN) === '1'
  }

  /** Schaltet die Engine ein oder aus (der Regler in der Oberfläche) */
  schalten(an: boolean): void {
    this.an = an
    localStorage.setItem(SPEICHER_AN, an ? '1' : '0')
    if (an) {
      if (this.wunsch) void this.analysiere(this.wunsch)
    } else {
      this.beenden()
    }
  }

  /** Analysiert eine Stellung. Eine laufende Suche wird abgebrochen. */
  async analysiere(fen: string): Promise<void> {
    this.wunsch = fen
    this.pausiert = false
    if (!this.an) return
    try {
      await this.starten()
    } catch {
      return
    }
    if (this.wunsch !== fen) return
    if (this.sucht) {
      // Dieselbe Stellung wird schon gerechnet: nichts zu tun
      if (!this.stopGesendet && fen === this.fen) return
      // Sonst beginnt die neue Suche, sobald die alte mit "bestmove" geantwortet hat
      this.stoppen()
      return
    }
    this.sucheStarten(fen)
  }

  /** Hält die Analyse an, ohne die Engine zu beenden */
  pausieren(): void {
    this.pausiert = true
    this.wunsch = null
    this.linien = []
    this.fen = null
    this.tiefe = 0
    if (this.sucht) this.stoppen()
  }

  private stoppen(): void {
    if (this.stopGesendet) return
    this.stopGesendet = true
    this.worker?.postMessage('stop')
  }

  private sucheStarten(fen: string): void {
    const brett = new Chess(fen)
    this.fen = fen
    this.tiefe = 0
    this.linien = []
    this.zwischenlinien = []
    // Partie vorbei: nichts zu rechnen
    this.partieVorbei = brett.isGameOver()
    if (this.partieVorbei) return
    this.sucht = true
    this.stopGesendet = false
    this.worker!.postMessage(`position fen ${fen}`)
    this.worker!.postMessage(`go depth ${MAX_TIEFE}`)
  }

  /** Lädt die Engine und wartet, bis sie bereit ist */
  private starten(): Promise<void> {
    if (this.bereitVersprechen) return this.bereitVersprechen
    this.zustand = 'laedt'
    this.fehler = null
    this.bereitVersprechen = new Promise((fertig, scheitern) => {
      let worker: Worker
      try {
        worker = new Worker(ENGINE_URL)
      } catch (f) {
        this.scheitern(t(`Die Engine ließ sich nicht starten: ${(f as Error).message}`, `The engine could not start: ${(f as Error).message}`))
        scheitern(f)
        return
      }
      this.worker = worker
      worker.onerror = (e) => {
        this.scheitern(t(`Die Engine ist abgestürzt: ${e.message || 'unbekannter Fehler'}`, `The engine crashed: ${e.message || 'unknown error'}`))
        scheitern(e)
      }
      worker.onmessage = (e: MessageEvent<string>) => {
        const zeile = String(e.data)
        if (zeile === 'uciok') {
          worker.postMessage(`setoption name MultiPV value ${LINIEN}`)
          worker.postMessage('setoption name Hash value 32')
          worker.postMessage('isready')
        } else if (zeile === 'readyok' && this.zustand === 'laedt') {
          this.zustand = 'bereit'
          fertig()
        } else {
          this.verarbeite(zeile)
        }
      }
      worker.postMessage('uci')
    })
    return this.bereitVersprechen
  }

  private scheitern(text: string): void {
    this.zustand = 'fehler'
    this.fehler = text
    this.worker?.terminate()
    this.worker = null
    this.bereitVersprechen = null
    this.sucht = false
  }

  /** Beendet den Worker ganz, damit er weder Speicher noch Rechenzeit braucht */
  private beenden(): void {
    this.worker?.terminate()
    this.worker = null
    this.bereitVersprechen = null
    this.sucht = false
    this.stopGesendet = false
    this.zustand = 'aus'
    this.linien = []
    this.fen = null
    this.tiefe = 0
  }

  /** Wertet eine Ausgabezeile der Engine aus */
  private verarbeite(zeile: string): void {
    if (zeile.startsWith('bestmove')) {
      const abgebrochen = this.stopGesendet
      this.sucht = false
      this.stopGesendet = false
      // Wartet eine Stellung? Nach einem Abbruch auch dieselbe noch einmal, sonst nur eine neue.
      if (this.wunsch && !this.pausiert && (abgebrochen || this.wunsch !== this.fen)) this.sucheStarten(this.wunsch)
      return
    }
    if (!zeile.startsWith('info') || !zeile.includes(' pv ') || !this.fen) return
    // Ausgaben einer abgebrochenen Suche gehören zu einer alten Stellung
    if (this.wunsch !== this.fen) return

    const teile = zeile.split(' ')
    const wert = (name: string) => teile[teile.indexOf(name) + 1]
    const tiefe = Number(wert('depth'))
    const nummer = Number(wert('multipv') ?? 1) || 1
    const art = wert('score')
    const zahl = Number(teile[teile.indexOf('score') + 2])
    const pv = teile.slice(teile.indexOf('pv') + 1)
    // Engine bewertet aus Sicht der Seite am Zug, wir zeigen immer aus Sicht von Weiß
    const vorzeichen = this.fen.split(' ')[1] === 'w' ? 1 : -1
    const bewertung: Bewertung = art === 'mate' ? { matt: zahl * vorzeichen } : { cp: zahl * vorzeichen }

    const linie: EngineLinie = { bewertung, zuege: alsSan(this.fen, pv), uci: pv[0] }
    this.zwischenlinien[nummer - 1] = linie
    // Erst anzeigen, wenn alle Linien einer Tiefe da sind, sonst springt die Liste
    if (nummer === LINIEN || nummer >= this.zwischenlinien.filter(Boolean).length) {
      this.tiefe = tiefe
      this.linien = this.zwischenlinien.filter(Boolean)
    }
  }
}

/** Übersetzt eine UCI-Zugfolge in SAN, so weit sie legal ist */
function alsSan(fen: string, uci: string[]): string[] {
  const brett = new Chess(fen)
  const san: string[] = []
  for (const zug of uci.slice(0, 12)) {
    try {
      san.push(brett.move({ from: zug.slice(0, 2), to: zug.slice(2, 4), promotion: zug[4] }).san)
    } catch {
      break
    }
  }
  return san
}

/** Bewertung als kurzer Text, etwa "+0,35", "−1,20" oder "#3" */
export function bewertungText(b: Bewertung): string {
  if (b.matt !== undefined) return b.matt === 0 ? '#' : `${b.matt > 0 ? '' : '−'}#${Math.abs(b.matt)}`
  const bauern = (b.cp ?? 0) / 100
  const text = Math.abs(bauern).toLocaleString(gebiet(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return bauern > 0 ? `+${text}` : bauern < 0 ? `−${text}` : text
}

/** Anteil für den Bewertungsbalken von Weiß, zwischen 0 und 1 */
export function weissAnteil(b: Bewertung | undefined): number {
  if (!b) return 0.5
  if (b.matt !== undefined) return b.matt > 0 ? 1 : b.matt < 0 ? 0 : 0.5
  // Dieselbe Gewinnwahrscheinlichkeit wie bei Lichess, aus Centipawns
  const cp = Math.max(-1000, Math.min(1000, b.cp ?? 0))
  return 1 / (1 + Math.exp(-0.00368208 * cp))
}

export const engine = new Engine()

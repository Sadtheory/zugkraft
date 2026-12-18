// Das gerade angezeigte geklaute Repertoire, damit die Pfeiltasten auch seine Züge kennen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import type { PgnKnoten } from '../repertoire/pgn'
import type { Farbe } from '../repertoire/typen'

class DiebVorschau {
  /** Name der beklauten Person, leer, wenn keine Vorschau offen ist */
  name = $state('')
  farbe = $state<Farbe>('white')
  /** Folgezüge je Stellung, Schlüssel sind die Züge ab der Grundstellung, etwa "e4 c5" */
  private folgen = $state.raw(new Map<string, string[]>())

  /** Übernimmt den Baum der Vorschau */
  setzen(name: string, farbe: Farbe, wurzel: PgnKnoten): void {
    const folgen = new Map<string, string[]>()
    const besuche = (k: PgnKnoten) => {
      if (k.kinder.length) folgen.set(k.pfad.join(' '), k.kinder.map((c) => c.san))
      k.kinder.forEach(besuche)
    }
    besuche(wurzel)
    this.name = name
    this.farbe = farbe
    this.folgen = folgen
  }

  leeren(): void {
    this.name = ''
    this.folgen = new Map()
  }

  /** Folgezüge in der Stellung nach diesen Zügen */
  folgezuege(verlauf: string[]): string[] {
    return this.folgen.get(verlauf.join(' ')) ?? []
  }
}

export const diebVorschau = new DiebVorschau()

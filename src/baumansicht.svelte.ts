// Ansicht des Repertoires: Liniennetz oder Zugliste. Der Browser merkt sich die Wahl.
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

export type Baumansicht = 'netz' | 'liste'
const SCHLUESSEL = 'zugkraft-baumansicht'

function gespeichert(): Baumansicht {
  try {
    return localStorage.getItem(SCHLUESSEL) === 'liste' ? 'liste' : 'netz'
  } catch {
    return 'netz'
  }
}

class Ansicht {
  aktuell = $state<Baumansicht>(gespeichert())

  setzen(neu: Baumansicht): void {
    this.aktuell = neu
    try {
      localStorage.setItem(SCHLUESSEL, neu)
    } catch {
      // ohne localStorage gilt die Wahl bis zum Neuladen
    }
  }
}

export const baumansicht = new Ansicht()

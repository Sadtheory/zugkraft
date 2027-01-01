// Farbwelt der Oberfläche: Petrol als Standard, Nachtblau und Nebel auf Wunsch
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)
//
// Die Farben stehen in src/style.css unter :root[data-farbwelt='…']. Hier wird nur umgeschaltet
// und die Wahl in localStorage gemerkt. public/farbwelt.js setzt sie beim Laden vor dem ersten Zeichnen.

export type Farbwelt = 'petrol' | 'nachtblau' | 'nebel'

/** grund und akzent sind die Farben aus style.css, für die Knöpfe und die Leiste des Browsers */
export const FARBWELTEN: { id: Farbwelt; de: string; en: string; grund: string; akzent: string }[] = [
  { id: 'petrol', de: 'Petrol', en: 'Petrol', grund: '#18242a', akzent: '#93cfc4' },
  { id: 'nachtblau', de: 'Nachtblau', en: 'Night blue', grund: '#0d0f14', akzent: '#7c9cff' },
  { id: 'nebel', de: 'Nebel', en: 'Mist', grund: '#cdd8d6', akzent: '#24574f' },
]

const SCHLUESSEL = 'zugkraft-farbwelt'

function gespeichert(): Farbwelt {
  try {
    const wert = localStorage.getItem(SCHLUESSEL)
    return FARBWELTEN.find((f) => f.id === wert)?.id ?? 'petrol'
  } catch {
    return 'petrol'
  }
}

class FarbweltWahl {
  aktuell = $state<Farbwelt>(gespeichert())

  constructor() {
    this.anwenden()
  }

  setzen(neu: Farbwelt): void {
    this.aktuell = neu
    this.anwenden()
    try {
      localStorage.setItem(SCHLUESSEL, neu)
    } catch {
      // ohne localStorage gilt die Wahl bis zum Neuladen
    }
  }

  private anwenden(): void {
    if (typeof document === 'undefined') return
    document.documentElement.dataset.farbwelt = this.aktuell
    const grund = FARBWELTEN.find((f) => f.id === this.aktuell)!.grund
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', grund)
  }
}

export const farbwelt = new FarbweltWahl()

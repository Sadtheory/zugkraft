// Sprache der Oberfläche: Deutsch als Standard, Englisch auf Wunsch
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Jeder Text steht direkt im Code als Paar t('Deutsch', 'English'). So bleibt der
// deutsche Text lesbar an seiner Stelle, und keine Übersetzung kann verloren gehen.
// Die Wahl liegt in localStorage. t() liest den Zustand, Svelte zeichnet also neu,
// sobald die Sprache wechselt.

export type Sprache = 'de' | 'en'

const SCHLUESSEL = 'zugkraft-sprache'

function gespeicherteSprache(): Sprache {
  try {
    return localStorage.getItem(SCHLUESSEL) === 'en' ? 'en' : 'de'
  } catch {
    return 'de'
  }
}

class SprachWahl {
  aktuell = $state<Sprache>(gespeicherteSprache())

  constructor() {
    if (typeof document !== 'undefined') document.documentElement.lang = this.aktuell
  }

  setzen(neu: Sprache): void {
    this.aktuell = neu
    if (typeof document !== 'undefined') document.documentElement.lang = neu
    try {
      localStorage.setItem(SCHLUESSEL, neu)
    } catch {
      // ohne localStorage gilt die Wahl bis zum Neuladen
    }
  }
}

export const sprache = new SprachWahl()

/** Gibt den Text in der gewählten Sprache zurück */
export function t(de: string, en: string): string {
  return sprache.aktuell === 'en' ? en : de
}

/** Zahl mit Einzahl oder Mehrzahl, etwa mehrzahl(3, 'Karte', 'Karten', 'card', 'cards') */
export function mehrzahl(n: number, deEins: string, deMehr: string, enEins: string, enMehr: string): string {
  return `${n} ${n === 1 ? t(deEins, enEins) : t(deMehr, enMehr)}`
}

/** Feste Namen aus der Datenbank, etwa die Ordner "Weiß" und "Schwarz", in der gewählten Sprache */
const FESTE_NAMEN: Record<string, string> = {
  Weiß: 'White',
  Schwarz: 'Black',
  'Eigene Linien': 'My lines',
  'Beispiel: Italienisch': 'Example: Italian Game',
}
export function nameAnzeige(name: string): string {
  return sprache.aktuell === 'en' ? (FESTE_NAMEN[name] ?? name) : name
}

/** Gebietsschema für Zahlen und Daten, etwa 1.234 oder 1,234 */
export function gebiet(): string {
  return sprache.aktuell === 'en' ? 'en-GB' : 'de-DE'
}

/** "Weiß" oder "Schwarz" in der gewählten Sprache */
export function farbeText(farbe: 'white' | 'black'): string {
  return farbe === 'white' ? t('Weiß', 'White') : t('Schwarz', 'Black')
}

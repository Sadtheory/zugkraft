// Reaktiver Anmeldezustand für Lichess, den alle Komponenten teilen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { abmelden, anmelden, gespeicherterToken, rueckleitungVerarbeiten } from './auth'
import { konto } from './api'

class Anmeldung {
  token = $state<string | null>(null)
  benutzer = $state<string | null>(null)
  fehler = $state<string | null>(null)

  /** Beim Start: Rückleitung von Lichess auswerten oder gespeicherten Token laden */
  async starten(): Promise<void> {
    try {
      this.token = (await rueckleitungVerarbeiten()) ?? gespeicherterToken()
      if (this.token) this.benutzer = (await konto(this.token)).username
    } catch (fehler) {
      this.fehler = (fehler as Error).message
    }
  }

  anmelden(): void {
    void anmelden()
  }

  async abmelden(): Promise<void> {
    await abmelden()
    this.token = null
    this.benutzer = null
  }
}

export const anmeldung = new Anmeldung()

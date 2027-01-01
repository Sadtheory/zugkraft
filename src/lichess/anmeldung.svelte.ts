// Reaktiver Anmeldezustand für Lichess, den alle Komponenten teilen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { abmelden, anmelden, gespeicherterToken, rueckleitungVerarbeiten, tokenVergessen } from './auth'
import { konto, LichessFehler, tokenRechte } from './api'

class Anmeldung {
  token = $state<string | null>(null)
  /** Anzeigename, etwa "Sadtheory" */
  benutzer = $state<string | null>(null)
  /** Lichess-ID in Kleinbuchstaben, so steht sie in den Partiedaten */
  benutzerId = $state<string | null>(null)
  fehler = $state<string | null>(null)
  /** Rechte des Tokens, ältere Anmeldungen haben nur study:read */
  rechte = $state<string[]>([])

  /** Beim Start: Rückleitung von Lichess auswerten oder gespeicherten Token laden */
  async starten(): Promise<void> {
    let neu: string | null = null
    try {
      neu = await rueckleitungVerarbeiten()
    } catch (fehler) {
      // Eine gescheiterte Rückleitung beendet eine bestehende Anmeldung nicht
      this.fehler = (fehler as Error).message
    }
    try {
      this.token = neu ?? gespeicherterToken()
      if (this.token) {
        const { id, username } = await konto(this.token)
        this.benutzer = username
        this.benutzerId = id
        this.rechte = await tokenRechte(this.token).catch(() => [])
      }
    } catch (fehler) {
      // Abgelaufener oder widerrufener Token: still abmelden, damit man sich neu anmelden kann
      if (fehler instanceof LichessFehler && fehler.status === 401) {
        tokenVergessen()
        this.token = null
        return
      }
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
    this.benutzerId = null
    this.rechte = []
  }

  /** true, wenn der Token Studien anlegen und füllen darf */
  get darfStudienSchreiben(): boolean {
    return this.rechte.includes('study:write')
  }
}

export const anmeldung = new Anmeldung()

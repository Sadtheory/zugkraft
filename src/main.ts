// Einstieg der App: Brett anzeigen und Lichess-Login anbinden
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import './style.css'
import { Brett } from './board/brett'
import { anmelden, gespeicherterToken, rueckleitungVerarbeiten } from './lichess/auth'
import { explorer, konto } from './lichess/api'

const status = document.querySelector<HTMLParagraphElement>('#status')!
const loginKnopf = document.querySelector<HTMLButtonElement>('#lichess-login')!

async function zeigeExplorer(fen: string): Promise<void> {
  // Der Opening Explorer verlangt inzwischen einen Lichess-Token (sonst Status 401)
  const token = gespeicherterToken()
  if (!token) {
    status.textContent = 'Melde dich mit Lichess an, um die häufigsten Antworten aus dem Opening Explorer zu sehen.'
    return
  }
  try {
    const daten = await explorer(fen, 'lichess', token)
    const haeufig = daten.moves.slice(0, 5).map((z) => z.san).join(', ')
    const name = daten.opening ? `${daten.opening.eco} ${daten.opening.name}` : 'unbekannte Eröffnung'
    status.textContent = `${name}. Häufige Antworten: ${haeufig || 'keine'}`
  } catch (fehler) {
    status.textContent = `Opening Explorer nicht erreichbar: ${(fehler as Error).message}`
  }
}

new Brett(document.querySelector<HTMLElement>('#brett')!, {
  nachZug: (_zug, brett) => void zeigeExplorer(brett.partie.fen()),
})

loginKnopf.addEventListener('click', () => void anmelden())

async function start(): Promise<void> {
  const token = (await rueckleitungVerarbeiten()) ?? gespeicherterToken()
  if (token) {
    const { username } = await konto(token)
    loginKnopf.textContent = `Angemeldet als ${username}`
    loginKnopf.disabled = true
  }
}

start().catch((fehler) => (status.textContent = (fehler as Error).message))

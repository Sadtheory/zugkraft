// Lichess-Login über OAuth 2.0 mit PKCE, vollständig im Browser
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Lichess verlangt keine registrierte Client-ID. Als client_id dient ein frei
// gewählter Name. Doku: https://lichess.org/api#tag/OAuth

import { t } from '../sprache/sprache.svelte'

const LICHESS = 'https://lichess.org'
const CLIENT_ID = 'zugkraft'
// study:read liest private Studien, study:write legt Studien an und füllt sie mit Kapiteln.
// Öffentliche Daten brauchen gar keinen Token.
const SCOPES = ['study:read', 'study:write']

const SCHLUESSEL_VERIFIER = 'zugkraft.pkce.verifier'
const SCHLUESSEL_STATE = 'zugkraft.pkce.state'
const SCHLUESSEL_TOKEN = 'zugkraft.lichess.token'

function redirectUri(): string {
  return `${location.origin}${location.pathname}`
}

/** Zufälliger String im base64url-Format */
function zufall(laenge = 32): string {
  const bytes = crypto.getRandomValues(new Uint8Array(laenge))
  return base64url(bytes)
}

function base64url(bytes: Uint8Array): string {
  let binaer = ''
  bytes.forEach((b) => (binaer += String.fromCharCode(b)))
  return btoa(binaer).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function challenge(verifier: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(hash))
}

/** Leitet zur Lichess-Anmeldung weiter */
export async function anmelden(): Promise<void> {
  const verifier = zufall(64)
  const state = zufall(16)
  sessionStorage.setItem(SCHLUESSEL_VERIFIER, verifier)
  sessionStorage.setItem(SCHLUESSEL_STATE, state)

  const parameter = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: await challenge(verifier),
    scope: SCOPES.join(' '),
    state,
  })
  location.assign(`${LICHESS}/oauth?${parameter}`)
}

/**
 * Wertet nach der Rückleitung den Code aus und tauscht ihn gegen einen Token.
 * Gibt den Token zurück oder null, wenn keine Rückleitung vorliegt.
 */
export async function rueckleitungVerarbeiten(): Promise<string | null> {
  const url = new URL(location.href)
  const code = url.searchParams.get('code')
  if (!code) return null

  const verifier = sessionStorage.getItem(SCHLUESSEL_VERIFIER)
  const state = sessionStorage.getItem(SCHLUESSEL_STATE)
  sessionStorage.removeItem(SCHLUESSEL_VERIFIER)
  sessionStorage.removeItem(SCHLUESSEL_STATE)
  // Code und state sofort aus der Adresse nehmen, auch wenn gleich etwas schiefgeht.
  // Sonst käme die Fehlermeldung bei jedem Neuladen wieder.
  history.replaceState(null, '', redirectUri())
  if (!verifier || url.searchParams.get('state') !== state) {
    throw new Error(t('Lichess-Anmeldung ungültig: state passt nicht', 'Lichess sign-in invalid: state does not match'))
  }

  const antwort = await fetch(`${LICHESS}/api/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri(),
      client_id: CLIENT_ID,
    }),
  })
  if (!antwort.ok) throw new Error(t(`Token-Abruf fehlgeschlagen: ${antwort.status}`, `Token request failed: ${antwort.status}`))

  const { access_token } = (await antwort.json()) as { access_token: string }
  localStorage.setItem(SCHLUESSEL_TOKEN, access_token)
  return access_token
}

export function gespeicherterToken(): string | null {
  return localStorage.getItem(SCHLUESSEL_TOKEN)
}

/** Entfernt den gespeicherten Token, ohne Lichess zu benachrichtigen */
export function tokenVergessen(): void {
  localStorage.removeItem(SCHLUESSEL_TOKEN)
}

/** Meldet ab und widerruft den Token bei Lichess */
export async function abmelden(): Promise<void> {
  const token = gespeicherterToken()
  localStorage.removeItem(SCHLUESSEL_TOKEN)
  if (token) {
    await fetch(`${LICHESS}/api/token`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {
      // Ohne Internet bleibt der Widerruf aus, hier ist der Token trotzdem weg
    })
  }
}

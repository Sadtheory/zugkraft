// Zugriff auf die Lichess-API: Konto, Studien, Partien und Opening Explorer
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Doku: https://lichess.org/api

const LICHESS = 'https://lichess.org'
const EXPLORER = 'https://explorer.lichess.ovh'

function kopfzeilen(token?: string | null, accept?: string): HeadersInit {
  const kopf: Record<string, string> = {}
  if (token) kopf.Authorization = `Bearer ${token}`
  if (accept) kopf.Accept = accept
  return kopf
}

async function pruefe(antwort: Response): Promise<Response> {
  if (!antwort.ok) throw new Error(`Lichess antwortet mit ${antwort.status} für ${antwort.url}`)
  return antwort
}

/** Benutzername und Profil des angemeldeten Kontos */
export async function konto(token: string): Promise<{ id: string; username: string }> {
  const antwort = await pruefe(await fetch(`${LICHESS}/api/account`, { headers: kopfzeilen(token) }))
  return antwort.json()
}

/** Exportiert alle Kapitel einer Studie als PGN */
export async function studieAlsPgn(studienId: string, token?: string | null): Promise<string> {
  const antwort = await pruefe(
    await fetch(`${LICHESS}/api/study/${studienId}.pgn?comments=true&variations=true`, {
      headers: kopfzeilen(token),
    }),
  )
  return antwort.text()
}

/** Lädt die letzten Partien eines Kontos als PGN */
export async function partienAlsPgn(benutzer: string, anzahl = 50, token?: string | null): Promise<string> {
  const parameter = new URLSearchParams({ max: String(anzahl), opening: 'true', moves: 'true' })
  const antwort = await pruefe(
    await fetch(`${LICHESS}/api/games/user/${encodeURIComponent(benutzer)}?${parameter}`, {
      headers: kopfzeilen(token, 'application/x-chess-pgn'),
    }),
  )
  return antwort.text()
}

/** Ein Zug aus dem Opening Explorer mit seiner Statistik */
export interface ExplorerZug {
  uci: string
  san: string
  white: number
  draws: number
  black: number
  averageRating?: number
}

export interface ExplorerAntwort {
  white: number
  draws: number
  black: number
  moves: ExplorerZug[]
  opening?: { eco: string; name: string } | null
}

/**
 * Fragt den Opening Explorer für eine Stellung ab.
 * "lichess" liefert Partien von Lichess, "masters" Meisterpartien.
 * Ohne Lichess-Token antwortet der Explorer mit Status 401 (Stand Dezember 2026).
 */
export async function explorer(
  fen: string,
  datenbank: 'lichess' | 'masters' = 'lichess',
  token?: string | null,
): Promise<ExplorerAntwort> {
  const parameter = new URLSearchParams({ fen })
  if (datenbank === 'lichess') {
    parameter.set('variant', 'standard')
    parameter.set('speeds', 'blitz,rapid,classical')
    parameter.set('ratings', '1600,1800,2000,2200')
  }
  const antwort = await pruefe(
    await fetch(`${EXPLORER}/${datenbank}?${parameter}`, { headers: kopfzeilen(token) }),
  )
  return antwort.json()
}

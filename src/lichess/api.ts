// Zugriff auf die Lichess-API: Konto, Studien, Partien und Opening Explorer
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Doku: https://lichess.org/api

import { t } from '../sprache/sprache.svelte'

const LICHESS = 'https://lichess.org'
const EXPLORER = 'https://explorer.lichess.ovh'

function kopfzeilen(token?: string | null, accept?: string): HeadersInit {
  const kopf: Record<string, string> = {}
  if (token) kopf.Authorization = `Bearer ${token}`
  if (accept) kopf.Accept = accept
  return kopf
}

/** Fehler mit HTTP-Status, damit Aufrufer etwa auf 429 (zu viele Anfragen) reagieren können */
export class LichessFehler extends Error {
  readonly status: number

  constructor(status: number, url: string) {
    super(t(`Lichess antwortet mit ${status} für ${url}`, `Lichess responded with ${status} for ${url}`))
    this.status = status
  }
}

async function pruefe(antwort: Response): Promise<Response> {
  if (!antwort.ok) throw new LichessFehler(antwort.status, antwort.url)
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

/** Exportiert ein einzelnes Kapitel einer Studie als PGN */
export async function kapitelAlsPgn(studienId: string, kapitelId: string, token?: string | null): Promise<string> {
  const antwort = await pruefe(
    await fetch(`${LICHESS}/api/study/${studienId}/${kapitelId}.pgn?comments=true&variations=true`, {
      headers: kopfzeilen(token),
    }),
  )
  return antwort.text()
}

/** Eine Studie aus der Liste eines Kontos */
export interface StudienInfo {
  id: string
  name: string
  createdAt: number
  updatedAt: number
}

/**
 * Listet die Studien eines Kontos, die neuesten zuerst.
 * Mit Token des Kontos (Scope study:read) sind auch private Studien dabei.
 */
export async function studienVon(benutzer: string, token?: string | null): Promise<StudienInfo[]> {
  const antwort = await pruefe(
    await fetch(`${LICHESS}/api/study/by/${encodeURIComponent(benutzer)}`, {
      headers: kopfzeilen(token, 'application/x-ndjson'),
    }),
  )
  const text = await antwort.text()
  return text
    .split('\n')
    .filter((zeile) => zeile.trim().length > 0)
    .map((zeile) => JSON.parse(zeile) as StudienInfo)
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

/** Rechte (Scopes) eines Tokens, etwa ["study:read", "study:write"] */
export async function tokenRechte(token: string): Promise<string[]> {
  const antwort = await pruefe(
    await fetch(`${LICHESS}/api/token/test`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: token }),
  )
  const daten = (await antwort.json()) as Record<string, { scopes?: string } | null>
  return (daten[token]?.scopes ?? '').split(',').filter(Boolean)
}

export type Sichtbarkeit = 'private' | 'unlisted' | 'public'

/** Legt eine neue Studie an (Scope study:write). Lichess erlaubt 30 neue Studien am Tag. */
export async function studieAnlegen(token: string, name: string, sichtbarkeit: Sichtbarkeit): Promise<string> {
  const antwort = await pruefe(
    await fetch(`${LICHESS}/api/study`, {
      method: 'POST',
      headers: kopfzeilen(token),
      body: new URLSearchParams({
        name: name.slice(0, 100),
        visibility: sichtbarkeit,
        computer: 'everyone',
        explorer: 'everyone',
        cloneable: 'everyone',
        shareable: 'everyone',
        chat: 'member',
      }),
    }),
  )
  return ((await antwort.json()) as { id: string }).id
}

/** Fügt PGN als Kapitel in eine Studie ein, mehrere Partien werden mehrere Kapitel */
export async function pgnInStudie(
  token: string,
  studienId: string,
  pgn: string,
  orientierung: 'white' | 'black',
): Promise<{ kapitel: { id: string; name: string }[]; fehler: string | null }> {
  const antwort = await pruefe(
    await fetch(`${LICHESS}/api/study/${studienId}/import-pgn`, {
      method: 'POST',
      headers: kopfzeilen(token),
      body: new URLSearchParams({ pgn, orientation: orientierung }),
    }),
  )
  const daten = (await antwort.json()) as { chapters: { id: string; name: string }[]; error?: string | null }
  return { kapitel: daten.chapters, fehler: daten.error ?? null }
}

/** Löscht ein Kapitel einer eigenen Studie endgültig */
export async function kapitelLoeschen(token: string, studienId: string, kapitelId: string): Promise<void> {
  await pruefe(await fetch(`${LICHESS}/api/study/${studienId}/${kapitelId}`, { method: 'DELETE', headers: kopfzeilen(token) }))
}

/** IDs aller Kapitel einer Studie, aus den ChapterURL-Zeilen ihres PGN-Exports */
export async function kapitelIds(studienId: string, token: string): Promise<string[]> {
  const pgn = await studieAlsPgn(studienId, token)
  return [...pgn.matchAll(/\[ChapterURL "[^"]*\/study\/[A-Za-z0-9]{8}\/([A-Za-z0-9]{8})"\]/g)].map((t) => t[1])
}

/**
 * Liest Studien- und Kapitel-ID aus einem Lichess-Link,
 * etwa https://lichess.org/study/AbCd1234 oder .../study/AbCd1234/EfGh5678.
 * Eine bloße Studien-ID mit 8 Zeichen geht auch.
 */
export function studienLink(eingabe: string): { studie: string; kapitel?: string } | null {
  const text = eingabe.trim()
  const treffer = text.match(/lichess\.org\/study\/([A-Za-z0-9]{8})(?:\/([A-Za-z0-9]{8}))?/)
  if (treffer) return { studie: treffer[1], kapitel: treffer[2] }
  if (/^[A-Za-z0-9]{8}$/.test(text)) return { studie: text }
  return null
}

/** Eine Partie aus dem NDJSON-Export von Lichess (nur die Felder, die Zugkraft nutzt) */
export interface LichessPartie {
  id: string
  variant: string
  speed: string
  status: string
  initialFen?: string
  /** Startzeit in Millisekunden seit 1970 */
  createdAt?: number
  winner?: 'white' | 'black'
  /** Züge in SAN, durch Leerzeichen getrennt */
  moves: string
  players: {
    white: { user?: { id: string; name: string } }
    black: { user?: { id: string; name: string } }
  }
  opening?: { eco: string; name: string; ply: number }
}

/** Lädt die letzten Partien eines Kontos als Objekte (NDJSON, eine Partie pro Zeile) */
export async function partien(benutzer: string, anzahl: number, token?: string | null): Promise<LichessPartie[]> {
  const parameter = new URLSearchParams({ max: String(anzahl), opening: 'true', moves: 'true' })
  const antwort = await pruefe(
    await fetch(`${LICHESS}/api/games/user/${encodeURIComponent(benutzer)}?${parameter}`, {
      headers: kopfzeilen(token, 'application/x-ndjson'),
    }),
  )
  const text = await antwort.text()
  return text
    .split('\n')
    .filter((zeile) => zeile.trim().length > 0)
    .map((zeile) => JSON.parse(zeile) as LichessPartie)
}

export interface StreamOptionen {
  /** nur Partien mit dieser Farbe des Spielers */
  farbe?: 'white' | 'black'
  /** Zeitkontrollen, etwa ["blitz", "rapid"] */
  tempo?: string[]
  anzahl: number
  token?: string | null
  /** wird nach jeder empfangenen Partie aufgerufen, etwa für eine Fortschrittsanzeige */
  beiPartie?: (anzahl: number) => void
  /** bricht den Download ab */
  abbruch?: AbortSignal
}

/**
 * Lädt die Partien eines beliebigen Kontos Stück für Stück (NDJSON-Stream).
 * Ohne Token liefert Lichess etwa 20 Partien pro Sekunde, angemeldet schneller.
 */
export async function partienStreamen(benutzer: string, o: StreamOptionen): Promise<LichessPartie[]> {
  const parameter = new URLSearchParams({ max: String(o.anzahl), moves: 'true', opening: 'true', clocks: 'false', evals: 'false' })
  if (o.farbe) parameter.set('color', o.farbe)
  if (o.tempo?.length) parameter.set('perfType', o.tempo.join(','))
  const antwort = await pruefe(
    await fetch(`${LICHESS}/api/games/user/${encodeURIComponent(benutzer)}?${parameter}`, {
      headers: kopfzeilen(o.token, 'application/x-ndjson'),
      signal: o.abbruch,
    }),
  )
  const liste: LichessPartie[] = []
  const leser = antwort.body!.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  for (;;) {
    const { value, done } = await leser.read()
    if (value) rest += value
    const zeilen = rest.split('\n')
    rest = done ? '' : (zeilen.pop() ?? '')
    for (const zeile of zeilen) {
      if (!zeile.trim()) continue
      liste.push(JSON.parse(zeile) as LichessPartie)
      o.beiPartie?.(liste.length)
    }
    if (done) break
  }
  return liste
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

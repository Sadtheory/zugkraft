// Gemeinsame Bausteine für die End-to-End-Tests
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, type Page } from '@playwright/test'
import { Chess } from 'chess.js'

type Farbe = 'white' | 'black'

/** Eine Karte im Format der Exportdatei, fällig ab `faellig` */
export interface Testkarte {
  farbe: Farbe
  linie: string[]
  san: string
  eroeffnung?: string
  kommentar?: string
  faellig?: Date
  /** schon einmal geübt: kommt als Wiederholung und wird sofort abgefragt, ohne Vorstellen */
  gelernt?: boolean
  /** so oft schon vergessen, ab 3 gilt die Karte als schwierig */
  vergessen?: number
}

/** Macht aus einer Linie alle Karten einer Farbe, wie beim Speichern auf dem Brett */
export function kartenAus(linie: string[], farbe: Farbe, extra: Partial<Testkarte> = {}): Testkarte[] {
  return linie.flatMap((san, i) => ((i % 2 === 0) === (farbe === 'white') ? [{ farbe, linie: linie.slice(0, i), san, ...extra }] : []))
}

/** Eine Lichess-Partie im NDJSON-Format der API */
export function partie(id: string, zuege: string, farbe: Farbe) {
  const ich = { user: { id: 'testerin', name: 'Testerin' } }
  const gegner = { user: { id: 'gegner', name: 'Gegner' } }
  return {
    id,
    variant: 'standard',
    speed: 'blitz',
    status: 'mate',
    createdAt: Date.UTC(2026, 0, 1),
    moves: zuege,
    opening: { eco: 'C20', name: 'Test', ply: 2 },
    players: farbe === 'white' ? { white: ich, black: gegner } : { white: gegner, black: ich },
  }
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }

/**
 * Stellt Lichess nach, damit die Tests ohne Konto und Internet laufen.
 * Mit `partien` gilt man als angemeldet, und der Partienexport liefert diese Partien.
 */
export async function lichessNachstellen(page: Page, partien?: ReturnType<typeof partie>[]) {
  await page.route(/https:\/\/(lichess\.org|explorer\.lichess\.ovh)\//, async (route) => {
    const url = route.request().url()
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (url.includes('/api/account')) return route.fulfill({ headers: CORS, json: { id: 'testerin', username: 'Testerin' } })
    if (url.includes('/api/games/user/')) {
      const ndjson = (partien ?? []).map((p) => JSON.stringify(p)).join('\n') + '\n'
      return route.fulfill({ headers: { ...CORS, 'content-type': 'application/x-ndjson' }, body: ndjson })
    }
    // Explorer und alles Übrige: leere Antwort
    return route.fulfill({ headers: CORS, json: { white: 0, draws: 0, black: 0, moves: [], opening: null } })
  })
  if (partien) await page.addInitScript(() => localStorage.setItem('zugkraft.lichess.token', 'testtoken'))
}

/**
 * Der Reiter „Training“. Sind Karten fällig, steht die Anzahl dahinter, etwa „Training 2“.
 * Die Zahl ändert sich auch mitten im Test, sobald die Minute wechselt.
 */
export function trainingsReiter(page: Page) {
  return page.getByRole('navigation', { name: 'Ansicht wählen' }).getByRole('button', { name: /^Training( \d+)?( \+\d+)?$/ })
}

/** Import und Export liegen in einem Menü, sobald das Repertoire Linien hat */
export async function menueOeffnen(page: Page) {
  await page.locator('.menue summary').click()
}

/** Öffnet die App mit leerer Kartei */
export async function oeffnen(page: Page) {
  await page.goto('/')
  await expect(trainingsReiter(page)).toBeVisible()
}

/** Liest Karten über „Sicherung einlesen“ ein, wie eine Exportdatei von einem anderen Gerät */
export async function kartenImportieren(page: Page, karten: Testkarte[]) {
  const datei = {
    format: 'zugkraft-lernkarten',
    version: 1,
    exportiert: new Date().toISOString(),
    karten: karten.map((k) => ({
      farbe: k.farbe,
      linie: k.linie,
      san: k.san,
      quelle: 'pgn',
      eroeffnung: k.eroeffnung,
      kommentar: k.kommentar,
      fsrs: {
        due: (k.faellig ?? new Date(Date.now() - 60_000)).toISOString(),
        stability: k.gelernt ? 3 : 0,
        difficulty: k.gelernt ? 5 : 0,
        elapsed_days: 0,
        scheduled_days: k.gelernt ? 3 : 0,
        learning_steps: 0,
        reps: k.gelernt ? 1 : 0,
        lapses: k.vergessen ?? 0,
        // 2 ist "Review" in ts-fsrs, 0 eine neue Karte
        state: k.gelernt ? 2 : 0,
        ...(k.gelernt ? { last_review: new Date(Date.now() - 3 * 86_400_000).toISOString() } : {}),
      },
    })),
  }
  await trainingsReiter(page).click()
  await page.locator('input[type="file"]').setInputFiles({
    name: 'karten.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(datei)),
  })
  await expect(page.getByText(/^Import fertig/)).toBeVisible()
  await expect(page.locator('.kacheln .wert').nth(2)).toHaveText(String(karten.length))
}

/** Mitte eines Feldes wie "e2" auf dem Brett, passend zur Drehung */
async function feld(page: Page, name: string) {
  const brett = page.locator('cg-board')
  // Am Handy kann das Brett aus dem Bild gescrollt sein
  await brett.scrollIntoViewIfNeeded()
  const box = (await brett.boundingBox())!
  const schwarzUnten = await page.locator('.cg-wrap.orientation-black').count()
  const spalte = name.charCodeAt(0) - 97
  const reihe = Number(name[1]) - 1
  const x = schwarzUnten ? 7 - spalte : spalte
  const y = schwarzUnten ? reihe : 7 - reihe
  const g = box.width / 8
  return { x: box.x + (x + 0.5) * g, y: box.y + (y + 0.5) * g }
}

/** Zieht eine Figur per Klick auf Start- und Zielfeld */
export async function ziehe(page: Page, von: string, nach: string) {
  for (const name of [von, nach]) {
    const p = await feld(page, name)
    await page.mouse.click(p.x, p.y)
  }
}

/** Spielt einen Zug in SAN in der Stellung nach `vorher` */
export async function spiele(page: Page, vorher: string[], san: string) {
  const brett = new Chess()
  vorher.forEach((z) => brett.move(z))
  const zug = brett.move(san)
  await ziehe(page, zug.from, zug.to)
}

/** Spielt eine ganze Linie ab der Grundstellung und speichert sie für eine Farbe */
export async function linieSpeichern(page: Page, linie: string[], farbe: Farbe) {
  await trainingsReiter(page).click()
  await page.getByTitle('Zur Grundstellung').click()
  for (let i = 0; i < linie.length; i++) {
    await spiele(page, linie.slice(0, i), linie[i])
    await expect(page.locator('.zugliste button.zug')).toHaveCount(i + 1)
  }
  await page.getByRole('button', { name: farbe === 'white' ? 'als Weiß' : 'als Schwarz' }).click()
}

/** Wartet, bis die Linie vorgespielt ist und das Training einen Zug erwartet */
export async function warteAufFrage(page: Page, frage: string) {
  await expect(page.locator('.frage .linie')).toHaveText(frage)
  await expect(page.locator('.trainingsstatus')).toHaveText(/^(Was spielst du hier|Spiele jetzt|Neuer Zug)/)
}

/** Wartet, bis eine neue Karte ihren Zug als Pfeil zeigt */
export async function warteAufNeu(page: Page, frage: string, san: string) {
  await expect(page.locator('.frage .linie')).toHaveText(frage)
  await expect(page.locator('.trainingsstatus')).toHaveText(`Neuer Zug: Spiel ${san} nach.`)
}

/** Nimmt den Fokus von Knöpfen, damit Tasten bei der App ankommen */
export async function fokusLoesen(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
}

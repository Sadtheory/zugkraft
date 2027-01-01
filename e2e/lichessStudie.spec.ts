// E2E: Geklautes Repertoire direkt als Lichess-Studie anlegen, mit nachgestelltem Lichess
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test, type Page } from '@playwright/test'
import { lichessNachstellen, oeffnen, partie } from './hilfen'

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }

/** Stellt die Studien-Schnittstelle nach, `rechte` sind die Scopes des Tokens */
async function studienNachstellen(page: Page, rechte: string) {
  const anfragen: string[] = []
  await page.route(/lichess\.org\/api\/(token\/test|study)/, async (route) => {
    const r = route.request()
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const url = r.url()
    anfragen.push(`${r.method()} ${new URL(url).pathname}`)
    if (url.endsWith('/api/token/test')) return route.fulfill({ headers: CORS, json: { testtoken: { scopes: rechte } } })
    if (url.endsWith('/api/study')) return route.fulfill({ headers: CORS, json: { id: 'Neu12345' } })
    if (url.includes('.pgn')) return route.fulfill({ headers: CORS, body: '[ChapterURL "https://lichess.org/study/Neu12345/Leer1234"]\n\n*\n' })
    if (url.includes('/import-pgn')) return route.fulfill({ headers: CORS, json: { chapters: [{ id: 'Kap00001', name: 'A' }, { id: 'Kap00002', name: 'B' }], error: null } })
    return route.fulfill({ status: 204, headers: CORS })
  })
  return anfragen
}

async function klauVorschauOeffnen(page: Page) {
  await oeffnen(page)
  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()
  await page.getByRole('button', { name: 'Von Spieler übernehmen' }).click()
  await page.getByPlaceholder('etwa DrNykterstein').fill('Testerin')
  await page.locator('form').getByRole('button', { name: 'Weiß', exact: true }).click()
  await page.getByRole('button', { name: 'Partien laden' }).click()
  await page.getByRole('slider').last().fill('1')
  await page.getByRole('button', { name: '→ Als Lichess-Studie' }).click()
}

const PARTIEN = [partie('a1', 'e4 c5 Nf3 d6 d4 cxd4', 'white'), partie('a2', 'e4 e6 d4 d5 Nc3', 'white')]

test('Neue Studie anlegen und Link anzeigen', async ({ page }) => {
  await lichessNachstellen(page, PARTIEN)
  const anfragen = await studienNachstellen(page, 'study:read,study:write')
  await klauVorschauOeffnen(page)

  const fenster = page.getByRole('region', { name: 'An Lichess-Studie senden' })
  await expect(fenster.getByLabel('Name')).toHaveValue('Repertoire von Testerin (Weiß)')
  await fenster.getByRole('button', { name: 'An Lichess senden' }).click()

  await expect(fenster).toContainText('Fertig. Zugkraft hat 2 Kapitel gesendet.')
  await expect(fenster.getByRole('link', { name: 'Repertoire von Testerin (Weiß)' })).toHaveAttribute('href', 'https://lichess.org/study/Neu12345')
  expect(anfragen).toContain('DELETE /api/study/Neu12345/Leer1234')
})

test('Ohne Schreibrecht bittet das Fenster um eine neue Anmeldung', async ({ page }) => {
  await lichessNachstellen(page, PARTIEN)
  await studienNachstellen(page, 'study:read')
  await klauVorschauOeffnen(page)
  const fenster = page.getByRole('region', { name: 'An Lichess-Studie senden' })
  await expect(fenster.getByRole('button', { name: 'Neu anmelden' })).toBeVisible()
  await expect(fenster.getByRole('button', { name: 'An Lichess senden' })).toHaveCount(0)
})

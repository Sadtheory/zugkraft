// E2E: vom leeren Training direkt zum Import einer Lichess-Studie
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { expect, test } from '@playwright/test'
import { lichessNachstellen, oeffnen, trainingsReiter } from './hilfen'

const STUDIE = `[Event "Mein Repertoire: Italienisch"]
[StudyName "Mein Repertoire"]
[ChapterName "Italienisch"]
[Orientation "white"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 *
`

test('Knopf im leeren Training führt zur Studie, danach liegen die Karten im Training', async ({ page }) => {
  await lichessNachstellen(page, [])
  await page.route(/lichess\.org\/api\/study\//, (route) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (route.request().url().includes('/by/')) return route.fulfill({ headers, body: JSON.stringify({ id: 'AbCd1234', name: 'Mein Repertoire', createdAt: 1, updatedAt: 1 }) + '\n' })
    return route.fulfill({ headers, body: STUDIE })
  })
  await oeffnen(page)
  await page.locator('.willkommen:visible').getByRole('button', { name: 'Lichess-Studie importieren' }).click()

  await expect(page.getByRole('heading', { name: 'Linien importieren' })).toBeInViewport()
  await page.locator('.studien').getByRole('button', { name: /Mein Repertoire/ }).click()
  await page.getByRole('button', { name: '3 Karten übernehmen' }).click()
  await trainingsReiter(page).click()
  await expect(page.getByRole('heading', { name: 'Deine Karten' })).toBeVisible()
  await expect(page.locator('.leer')).toHaveCount(0)
})

test('Nach der Anmeldung aus dem Import heraus ist der Import wieder offen, aber nur einmal', async ({ page }) => {
  await lichessNachstellen(page, [])
  // Ohne Token beginnen. Die Anmeldeseite von Lichess leitet hier sofort mit Token zurück.
  let angemeldet = false
  await page.route(/lichess\.org\/api\/account/, (route) =>
    route.fulfill(angemeldet ? { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: { id: 'testerin', username: 'Testerin' } } : { status: 401, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }),
  )
  await page.route(/lichess\.org\/oauth/, (route) => {
    angemeldet = true
    return route.fulfill({ contentType: 'text/html', body: '<p>Anmeldeseite</p>' })
  })
  await oeffnen(page)
  await page.locator('.willkommen:visible').getByRole('button', { name: 'Lichess-Studie importieren' }).click()
  await page.getByRole('button', { name: 'Anmelden und Studien zeigen' }).click()
  await expect(page.getByText('Anmeldeseite')).toBeVisible()

  await oeffnen(page)
  await expect(page.getByRole('heading', { name: 'Linien importieren' })).toBeInViewport()
  await page.reload()
  await expect(page.getByText('Testerin')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Linien importieren' })).toHaveCount(0)
})

test('Am Computer bleibt das Brett beim Öffnen des Imports ganz sichtbar', async ({ page }, info) => {
  test.skip(info.project.name !== 'computer', 'Am Handy steht das Brett über dem Import')
  await lichessNachstellen(page)
  await oeffnen(page)
  await page.locator('.willkommen:visible').getByRole('button', { name: 'Lichess-Studie importieren' }).click()
  await expect(page.getByRole('heading', { name: 'Linien importieren' })).toBeInViewport()
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

test('Einstieg am Handy öffnet den Studien-Import', async ({ page }, info) => {
  test.skip(info.project.name !== 'handy', 'Den Kasten gibt es nur am Handy')
  await lichessNachstellen(page)
  await oeffnen(page)
  await page.locator('.einstieg').getByRole('button', { name: 'Lichess-Studie importieren' }).click()
  await expect(page.getByRole('heading', { name: 'Linien importieren' })).toBeInViewport()
})

test('PGN bei „Sicherung einlesen“ verweist auf den richtigen Import', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await expect(page.getByRole('button', { name: 'Sicherung einlesen' })).toBeVisible()
  await page.locator('.austausch input[type="file"]').setInputFiles({ name: 'linien.pgn', mimeType: 'text/plain', buffer: Buffer.from(STUDIE) })
  await expect(page.locator('.austausch .meldung')).toHaveText('Das ist eine PGN-Datei. Lies sie im Reiter „Repertoire“ mit „↥ Importieren“ ein.')
})

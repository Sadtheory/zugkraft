// Schwierige Karten: oft vergessene Züge markieren und gezielt üben, Kopfzeile am Handy
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { test, expect, type Page } from '@playwright/test'
import { kartenAus, kartenImportieren, oeffnen, warteAufFrage, ziehe } from './hilfen'

const morgen = new Date(Date.now() + 86_400_000)
const linie = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']

/** Klappt alle Ordner auf, ihr Inhalt entsteht erst dabei */
async function allesAufklappen(page: Page) {
  const zu = page.locator('details.ordner:not([open]) > summary:visible')
  await expect(async () => {
    if (await zu.count()) await zu.first().click({ position: { x: 8, y: 8 } })
    await expect(page.locator('.kartenliste').first()).toBeVisible({ timeout: 200 })
    await expect(zu).toHaveCount(0, { timeout: 200 })
  }).toPass({ timeout: 10_000 })
}

test('Oft vergessene Karten sind markiert und lassen sich gezielt üben', async ({ page }) => {
  await oeffnen(page)
  // Nichts ist fällig, nur Nf3 wurde schon dreimal vergessen
  const karten = kartenAus(linie, 'white', { gelernt: true, faellig: morgen }).map((k) => (k.san === 'Nf3' ? { ...k, vergessen: 3 } : k))
  await kartenImportieren(page, karten)

  const hinweis = page.locator('.schwierige')
  await expect(hinweis).toContainText('1 schwierige Karte')
  await expect(hinweis).toContainText('Diese Züge hast du schon mindestens 3-mal vergessen.')
  await expect(page.locator('.ordner.mappe > summary .anzahl .schwer')).toHaveText('⚑ 1')
  await allesAufklappen(page)
  await expect(page.locator('.kartenliste .schwer')).toHaveText('⚑ 3×')
  await expect(page.locator('.kartenliste .schwer')).toHaveCount(1)

  await hinweis.getByRole('button', { name: /Üben/ }).click()
  await expect(page.locator('.vorbereitung')).toHaveText('Gezielt üben: Schwierige Karten')
  await expect(page.locator('.fortschritt')).toContainText('/ 1')
  await warteAufFrage(page, '1. e4 e5 2. ?')
  await ziehe(page, 'g1', 'f3')
  await expect(page.getByRole('heading', { name: 'Schwierige Karten geübt' })).toBeVisible()
})

test('Ohne oft vergessene Karten bleibt der Hinweis weg', async ({ page }) => {
  await oeffnen(page)
  await kartenImportieren(page, kartenAus(linie, 'white', { gelernt: true, vergessen: 2 }))
  await allesAufklappen(page)
  await expect(page.locator('.schwierige')).toHaveCount(0)
  await expect(page.locator('.kartenliste .schwer')).toHaveCount(0)
})

test('Am Handy scrollt die Kopfzeile mit und verdeckt das Brett nicht', async ({ page }, info) => {
  test.skip(info.project.name !== 'handy', 'nur am Handy')
  await oeffnen(page)
  await page.locator('.einstieg .zu').click()
  await page.mouse.wheel(0, 150)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100)
  const kopf = (await page.locator('header.kopf').boundingBox())!
  const brett = (await page.locator('cg-board').boundingBox())!
  expect(kopf.y + kopf.height).toBeLessThanOrEqual(brett.y + 1)
})

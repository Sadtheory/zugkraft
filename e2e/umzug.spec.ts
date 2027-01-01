// E2E-Tests: Hinweis auf den Umzug an der alten Adresse, Schutz vor dem Einbetten
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { expect, test, type Page } from '@playwright/test'
import { kartenAus, kartenImportieren, lichessNachstellen, oeffnen } from './hilfen'

const ALT = 'https://zugkraft-production.up.railway.app'

/** Zeigt die App aus dem Testserver unter der alten Adresse */
async function alteSeite(page: Page, baseURL: string) {
  await lichessNachstellen(page)
  await page.route(`${ALT}/**`, async (route) => {
    const antwort = await route.fetch({ url: route.request().url().replace(ALT, baseURL) })
    await route.fulfill({ response: antwort })
  })
  await page.goto(`${ALT}/`)
}

test('die alte Adresse speichert die Karten und führt zur neuen Seite', async ({ page, baseURL }) => {
  await alteSeite(page, baseURL!)
  const hinweis = page.getByRole('region', { name: 'Zugkraft ist umgezogen' })
  await expect(hinweis.getByRole('link', { name: 'Neue Seite öffnen' })).toHaveAttribute('href', 'https://sadtheory.github.io/zugkraft/')
  // Ohne Karten gibt es nichts mitzunehmen
  await expect(hinweis.getByRole('button')).toHaveCount(0)

  await kartenImportieren(page, kartenAus(['e4', 'e5', 'Nf3'], 'white'))
  const datei = page.waitForEvent('download')
  await hinweis.getByRole('button', { name: 'Karten speichern' }).click()
  expect((await datei).suggestedFilename()).toMatch(/\.json$/)
  await expect(hinweis).toContainText('Datei gespeichert')
})

test('an anderen Adressen gibt es keinen Umzugshinweis', async ({ page }) => {
  await oeffnen(page)
  await expect(page.locator('.umzug')).toHaveCount(0)
})

test('in einem fremden Rahmen startet die App nicht', async ({ page }) => {
  await page.goto('/')
  await page.setContent(`<iframe src="${new URL('/', page.url())}"></iframe>`)
  const rahmen = page.frameLocator('iframe')
  await expect(rahmen.getByRole('link', { name: 'Zugkraft' })).toBeVisible()
  await expect(rahmen.locator('.reiter')).toHaveCount(0)
})

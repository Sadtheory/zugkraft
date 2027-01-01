// E2E-Test: Eine fehlgeschlagene Anmeldung lässt keinen Code in der Adresse stehen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { expect, test } from '@playwright/test'
import { lichessNachstellen } from './hilfen'

test('räumt Code und state nach einer falschen Rückleitung aus der Adresse', async ({ page }) => {
  await lichessNachstellen(page)
  await page.goto('/?code=fremd&state=falsch')
  await expect(page.locator('.banner')).toContainText('state passt nicht')
  await expect(page).toHaveURL((url) => url.search === '')
})

test('eine falsche Rückleitung beendet eine bestehende Anmeldung nicht', async ({ page }) => {
  await lichessNachstellen(page, [])
  await page.goto('/?code=fremd&state=falsch')
  await expect(page.locator('.chip')).toContainText('Testerin')
})

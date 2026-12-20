// Sprachwahl: Deutsch ist Standard, Englisch lässt sich einstellen und bleibt nach dem Neuladen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { test, expect } from '@playwright/test'
import { oeffnen, spiele } from './hilfen'

test('Deutsch ist Standard, Englisch bleibt nach dem Neuladen', async ({ page }) => {
  await oeffnen(page)
  const de = page.getByRole('button', { name: 'DE', exact: true })
  const en = page.getByRole('button', { name: 'EN', exact: true })
  await expect(de).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('html')).toHaveAttribute('lang', 'de')
  await expect(page.getByRole('button', { name: 'Mit Lichess anmelden' })).toBeVisible()

  await en.click()
  await expect(en).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('button', { name: 'Sign in with Lichess' })).toBeVisible()
  await expect(page.locator('.lerntext')).toHaveText('Play moves, then learn them:')

  // Gespeicherte Namen erscheinen übersetzt, die Daten bleiben gleich
  await spiele(page, [], 'e4')
  await page.locator('.lernleiste').getByRole('button', { name: 'as White' }).click()
  await expect(page.locator('.lerntext')).toHaveText('1 new card saved in “My lines”.')
  await expect(page.getByRole('button', { name: 'Start training (1)' })).toBeVisible()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Sign in with Lichess' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start training (1)' })).toBeVisible()

  // Zurück auf Deutsch
  await page.getByRole('button', { name: 'DE', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Training starten (1)' })).toBeVisible()
})

test('Datenschutz auf Englisch mit Hinweis auf die verbindliche Fassung', async ({ page }) => {
  await oeffnen(page)
  await page.getByRole('button', { name: 'EN', exact: true }).click()
  await page.getByRole('link', { name: 'Privacy' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy')
  await expect(page.locator('.hinweis-sprache')).toContainText('Only the German version is legally binding.')
  await page.getByRole('button', { name: '← Back to the app' }).click()
})

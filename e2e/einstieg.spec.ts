// Einstieg für neue Nutzer: Speichern unter dem Brett, Beispiel, Hinweise ohne Karten
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { test, expect } from '@playwright/test'
import { oeffnen, spiele, trainingsReiter } from './hilfen'

test('Speichern steht unter dem Brett und geht erst nach einem Zug', async ({ page }) => {
  await oeffnen(page)
  const weiss = page.locator('.lernleiste').getByRole('button', { name: 'als Weiß' })
  await expect(weiss).toBeDisabled()
  await expect(page.locator('.lerntext')).toHaveText('Spiele Züge, dann lerne sie:')
  await expect(page.locator('.nichtsfaellig')).toContainText('Gerade nichts fällig')

  await spiele(page, [], 'e4')
  await expect(page.locator('.lerntext')).toHaveText('Diese Linie lernen:')
  await weiss.click()
  await expect(page.locator('.lerntext')).toHaveText('1 neue Karte in „Eigene Linien“ gespeichert.')
  await expect(page.getByRole('button', { name: 'Training starten (1)' })).toBeVisible()
})

test('Beispiel-Repertoire zum Ausprobieren', async ({ page }) => {
  await oeffnen(page)
  await trainingsReiter(page).click()
  await page.locator('.beispiel').getByRole('button', { name: 'Beispiel ausprobieren' }).click()
  await expect(page.getByRole('button', { name: 'Training starten (7)' })).toBeVisible()
  await expect(page.locator('.ordnername', { hasText: 'Beispiel: Italienisch' })).toBeVisible()
  // Mit Karten verschwindet das Angebot
  await expect(page.getByRole('button', { name: 'Beispiel ausprobieren' })).toHaveCount(0)
})

test('Ohne Anmeldung zeigt „Partien“ ein Schloss', async ({ page }) => {
  await oeffnen(page)
  await expect(page.getByRole('button', { name: /Partien/ }).locator('.schloss')).toBeVisible()
})

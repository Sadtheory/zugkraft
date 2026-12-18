// E2E: eigene Partien gegen das Repertoire abgleichen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test } from '@playwright/test'
import { fokusLoesen, kartenAus, kartenImportieren, lichessNachstellen, oeffnen, partie } from './hilfen'

test('Abgleich zeigt Abweichung und Lücke, Pfeiltasten springen durch die Einträge', async ({ page }) => {
  await lichessNachstellen(page, [partie('p1', 'e4 e5 Bc4 Nc6 Qh5', 'white'), partie('p2', 'e4 c5 Nf3 d6', 'white')])
  await oeffnen(page)
  await expect(page.getByText('Testerin')).toBeVisible()
  await kartenImportieren(page, kartenAus(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'white'))

  await page.getByRole('button', { name: 'Partien', exact: true }).click()
  await page.getByRole('button', { name: 'Mein Repertoire' }).click()
  // Neu abgleichen, damit die eben importierten Karten zählen
  await page.getByRole('button', { name: /^(Neu|Abgleichen)$/ }).click()

  const befunde = page.locator('.befunde li')
  await expect(befunde.filter({ hasText: 'Bc4' })).toBeVisible()
  await expect(befunde.filter({ hasText: 'c5' })).toBeVisible()

  await fokusLoesen(page)
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('.befunde li.gewaehlt')).toContainText('Bc4')
  await expect(page.locator('.zugliste button.zug')).toHaveText(['e4', 'e5'])

  // Die Linie steht ab der Grundstellung da, also geht ← zurück
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('.zugliste button.zug.aktiv')).toHaveText('e4')

  await page.keyboard.press('ArrowDown')
  await expect(page.locator('.befunde li.gewaehlt')).toContainText('c5')
})

// E2E: Pfeiltasten und das Fenster zur Zugauswahl im Repertoire
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test } from '@playwright/test'
import { fokusLoesen, lichessNachstellen, linieSpeichern, oeffnen } from './hilfen'

test('Pfeiltasten gehen durch das Repertoire und fragen an Abzweigungen', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await linieSpeichern(page, ['e4', 'e5', 'Nf3'], 'white')
  await linieSpeichern(page, ['e4', 'c5', 'Nf3'], 'white')

  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()
  await page.getByTitle('Zur Grundstellung').click()
  await fokusLoesen(page)

  const zuege = page.locator('.zugliste button.zug')
  // Nur eine Fortsetzung: → spielt sie direkt
  await page.keyboard.press('ArrowRight')
  await expect(zuege).toHaveText(['e4'])

  // Zwei Fortsetzungen: das Fenster fragt nach
  await page.keyboard.press('ArrowRight')
  const fenster = page.getByRole('dialog')
  await expect(fenster).toBeVisible()
  await expect(fenster.getByRole('option')).toHaveCount(2)
  // Die Auswahl zeigt den Zug mit Nummer, etwa "1... c5", die Zugliste nur "c5"
  const zweite = (await fenster.locator('.san').nth(1).textContent())!.trim().split(' ').pop()!
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(fenster).toBeHidden()
  await expect(zuege.nth(1)).toHaveText(zweite)

  // Zurück, an den Anfang und wieder ans Ende
  await page.keyboard.press('ArrowRight')
  await expect(zuege).toHaveCount(3)
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('.zugliste button.zug.aktiv')).toHaveText(zweite)
  await page.keyboard.press('Home')
  await expect(page.locator('.zugliste button.zug.aktiv')).toHaveCount(0)
  await page.keyboard.press('End')
  await expect(page.locator('.zugliste button.zug.aktiv')).toHaveText('Nf3')
})

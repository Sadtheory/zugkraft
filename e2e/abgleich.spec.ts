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

test('Fehler üben, Absicht markieren und Zuggrenze', async ({ page }) => {
  await lichessNachstellen(page, [
    partie('p1', 'e4 e5 Nc3 Nc6', 'white'),
    partie('p2', 'd4 d5 c4', 'white'),
    partie('p3', 'e4 e5 Nf3 Nc6 Bc4 Bc5', 'white'),
  ])
  await oeffnen(page)
  await expect(page.getByText('Testerin')).toBeVisible()
  const morgen = new Date(Date.now() + 86_400_000)
  await kartenImportieren(page, kartenAus(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'white', { gelernt: true, faellig: morgen }))

  await page.getByRole('button', { name: 'Partien', exact: true }).click()
  await page.getByRole('button', { name: 'Mein Repertoire' }).click()
  await page.getByRole('button', { name: /^(Neu|Abgleichen)$/ }).click()

  const befunde = page.locator('.befunde li')
  const nc3 = befunde.filter({ hasText: 'Nc3' })
  const bc4 = befunde.filter({ hasText: 'Bc4' })
  // Standard ab Zug 2: 1.d4 ist die Wahl einer anderen Eröffnung, kein Fehler
  await expect(page.locator('.grenze select')).toHaveValue('2')
  await expect(nc3).toBeVisible()
  await expect(bc4).toBeVisible()
  await expect(befunde.filter({ hasText: 'd4' })).toHaveCount(0)
  await expect(page.getByText('Eine Partie zählt nicht als Fehler')).toBeVisible()

  // Fehler: Die Karte kommt sofort ins Training
  await nc3.getByRole('button', { name: 'Fehler – üben' }).click()
  await expect(nc3).toContainText('im Training fällig')
  await expect(page.getByText('1 Karte ist jetzt im Training fällig.')).toBeVisible()

  // Absicht: Bc4 verschwindet und steht unter „Bewusst anders gespielt“
  await bc4.getByRole('button', { name: 'War Absicht' }).click()
  await expect(bc4).toHaveCount(0)
  const absichten = page.locator('.absichten li')
  await expect(absichten).toHaveCount(1)
  await expect(absichten).toContainText('Bc4 statt Bb5')
  await expect(page.getByText('2 Partien zählen nicht als Fehler')).toBeVisible()

  // Die Wahl bleibt nach dem Neuladen
  await page.reload()
  await page.getByRole('button', { name: 'Partien', exact: true }).click()
  await page.getByRole('button', { name: 'Mein Repertoire' }).click()
  await expect(nc3).toBeVisible()
  await expect(bc4).toHaveCount(0)

  // Doch ein Fehler: Bc4 ist wieder da
  await absichten.getByRole('button', { name: 'Doch ein Fehler' }).click()
  await expect(bc4).toBeVisible()
  await expect(absichten).toHaveCount(0)

  // Ab Zug 3 zählt Nc3 im 2. Zug nicht mehr
  await page.locator('.grenze select').selectOption('3')
  await expect(nc3).toHaveCount(0)
  await expect(bc4).toBeVisible()
})

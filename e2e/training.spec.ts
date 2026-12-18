// E2E: Trainingsrunde mit Fehler, Pfeilen und Weiter-Karte
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test } from '@playwright/test'
import { kartenAus, kartenImportieren, lichessNachstellen, linieSpeichern, oeffnen, warteAufFrage, ziehe } from './hilfen'

test.beforeEach(async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
})

test('Training mit falschem Zug, Hinweis und Pfeilen', async ({ page }) => {
  await linieSpeichern(page, ['e4', 'e5', 'Nf3'], 'white')
  await page.getByRole('button', { name: /Training starten/ }).click()

  const status = page.locator('.trainingsstatus')
  await warteAufFrage(page, '1. ?')

  // Falscher Zug: Hinweis auf dem Brett, danach roter und grüner Pfeil
  await ziehe(page, 'd2', 'd4')
  await expect(page.locator('.fehlerbanner')).toHaveText('Nicht ganz, richtig ist e4')
  await expect(page.locator('.fehlerbanner')).toHaveText('Zieh jetzt e4')
  await expect(status).toHaveClass(/schlecht/)
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(2)

  // Richtig nachziehen, dann geht es von selbst weiter
  await ziehe(page, 'e2', 'e4')
  await expect(status).toHaveText('Richtig! e4')
  await warteAufFrage(page, '1. e4 e5 2. ?')
  await ziehe(page, 'g1', 'f3')
  await expect(status).toHaveText('Richtig! Nf3')

  // Die falsch beantwortete Karte kommt am Ende noch einmal
  await warteAufFrage(page, '1. ?')
  await ziehe(page, 'e2', 'e4')
  await expect(page.getByRole('heading', { name: 'Runde geschafft' })).toBeVisible()
})

test('Weiter-Karte mit Erklärung mitten auf dem Brett', async ({ page }) => {
  await kartenImportieren(page, [
    ...kartenAus(['e4', 'e5', 'Nf3'], 'white').map((k) => ({
      ...k,
      kommentar: k.san === 'e4' ? 'Der Königsbauer besetzt das Zentrum.' : 'Der Springer greift e5 an.',
    })),
  ])
  await page.getByRole('button', { name: /Training starten/ }).click()

  await warteAufFrage(page, '1. ?')
  await ziehe(page, 'e2', 'e4')
  const karte = page.locator('.weiterkarte')
  await expect(karte).toContainText('Der Königsbauer besetzt das Zentrum.')
  // Ohne Scrollen sichtbar, auch am Handy
  await expect(karte).toBeInViewport()

  // Weiter mit Enter. Die Variante läuft weiter, ohne dass 1. e4 neu vorgespielt wird
  await page.keyboard.press('Enter')
  await expect(karte).toBeHidden()
  await warteAufFrage(page, '1. e4 e5 2. ?')
  // Nur 1... e5 kam neu dazu, 1. e4 stand schon
  await expect(page.locator('.zugliste button.zug')).toHaveText(['e4', 'e5'])

  // Weiter per Klick oder Tipp auf die Karte
  await ziehe(page, 'g1', 'f3')
  await expect(karte).toContainText('Der Springer greift e5 an.')
  await page.locator('.weiterschleier').click()
  await expect(page.getByRole('heading', { name: 'Runde geschafft' })).toBeVisible()
})

// E2E: Der Hinweis markiert nur das Zielfeld, bei der Rochade König und Turm
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test } from '@playwright/test'
import { fokusLoesen, kartenImportieren, lichessNachstellen, oeffnen, warteAufFrage, ziehe } from './hilfen'

test.beforeEach(async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
})

/** Namen der grün markierten Felder, etwa ["f3"] */
async function markierteFelder(page: import('@playwright/test').Page) {
  return page.evaluate(() => {
    const brett = document.querySelector('cg-board')!.getBoundingClientRect()
    const schwarz = !!document.querySelector('.cg-wrap.orientation-black')
    return [...document.querySelectorAll('cg-board square.hinweis')].map((q) => {
      const r = q.getBoundingClientRect()
      const g = brett.width / 8
      const spalte = Math.round((r.left - brett.left) / g)
      const zeile = Math.round((r.top - brett.top) / g)
      const datei = schwarz ? 7 - spalte : spalte
      const rang = schwarz ? zeile + 1 : 8 - zeile
      return String.fromCharCode(97 + datei) + rang
    }).sort()
  })
}

test('Hinweis zeigt nur das Zielfeld, keinen Pfeil', async ({ page }) => {
  await kartenImportieren(page, [{ farbe: 'white', linie: ['e4', 'e5'], san: 'Nf3', gelernt: true }])
  await page.getByRole('button', { name: /Training starten/ }).click()
  await warteAufFrage(page, '1. e4 e5 2. ?')

  await page.getByRole('button', { name: 'Hinweis (H)' }).click()
  await expect.poll(() => markierteFelder(page)).toEqual(['f3'])
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Hinweis (H)' })).toBeDisabled()

  await ziehe(page, 'g1', 'f3')
  await expect(page.locator('.trainingsstatus')).toHaveText('Richtig! Nf3')
  await expect(page.locator('cg-board square.hinweis')).toHaveCount(0)
})

test('Hinweis per Taste H markiert bei der Rochade König und Turm', async ({ page }) => {
  await kartenImportieren(page, [{ farbe: 'white', linie: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], san: 'O-O', gelernt: true }])
  await page.getByRole('button', { name: /Training starten/ }).click()
  await warteAufFrage(page, '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. ?')

  await fokusLoesen(page)
  await page.keyboard.press('h')
  await expect.poll(() => markierteFelder(page)).toEqual(['f1', 'g1'])
})

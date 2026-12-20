// Sprachwahl: Deutsch ist Standard, Englisch lässt sich einstellen und bleibt nach dem Neuladen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { test, expect } from '@playwright/test'
import { lichessNachstellen, oeffnen, spiele, ziehe } from './hilfen'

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

test('Trainingsrunde auf Englisch, ohne deutsche Reste', async ({ page }) => {
  await lichessNachstellen(page)
  await page.addInitScript(() => localStorage.setItem('zugkraft-sprache', 'en'))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Sign in with Lichess' })).toBeVisible()

  // Deutsche Wörter, die in der englischen Oberfläche nie vorkommen dürfen
  const deutsch = /[äöüßÄÖÜ]|\b(und|der|die|das|nicht|noch|Karte|Karten|Zug|Linie|Linien|Spiele|Weiß|Schwarz)\b/
  async function keinDeutsch(wo: string) {
    const text = await page.locator('body').innerText()
    const treffer = text.split('\n').filter((z) => deutsch.test(z))
    expect(treffer, `Deutsch in ${wo}`).toEqual([])
  }
  const reiter = page.locator('.reiter button')

  await keinDeutsch('Training leer')
  await spiele(page, [], 'e4')
  await page.locator('.lernleiste').getByRole('button', { name: 'as White' }).click()
  await keinDeutsch('nach dem Speichern')

  await reiter.first().click()
  await page.getByRole('button', { name: 'Start training (1)' }).click()
  const status = page.locator('.trainingsstatus')
  await expect(status).toHaveText('New move: play e4.')
  await keinDeutsch('neue Karte')
  await ziehe(page, 'e2', 'e4')
  await expect(status).toHaveText('What do you play here? Move on the board.')
  await ziehe(page, 'd2', 'd4')
  await expect(page.locator('.fehlerbanner')).toHaveText('Now play e4')
  await keinDeutsch('Korrektur')
  await ziehe(page, 'e2', 'e4')
  await expect(status).toHaveText('What do you play here? Move on the board.')
  await ziehe(page, 'e2', 'e4')
  await expect(page.getByRole('heading', { name: 'Round complete' })).toBeVisible()
  await expect(page.locator('.rundenfehler h3')).toHaveText('What you got wrong')
  await expect(page.locator('.rundenfehler .gespielt')).toHaveText('not d4')
  await keinDeutsch('Rundenende')

  for (const name of ['Repertoire', 'Games', 'Explorer']) {
    await reiter.filter({ hasText: name }).click()
    await keinDeutsch(name)
  }
})

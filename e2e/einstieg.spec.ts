// Einstieg für neue Nutzer: Speichern unter dem Brett, Beispiel, Hinweise ohne Karten
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { test, expect, type Page } from '@playwright/test'
import { oeffnen, spiele, warteAufNeu } from './hilfen'

test('Speichern steht unter dem Brett und geht erst nach einem Zug', async ({ page }) => {
  await oeffnen(page)
  const weiss = page.locator('.lernleiste').getByRole('button', { name: 'als Weiß' })
  await expect(weiss).toBeDisabled()
  await expect(page.locator('.lerntext')).toHaveText('Spiele Züge, dann lerne sie:')

  await spiele(page, [], 'e4')
  await expect(page.locator('.lerntext')).toHaveText('Diese Linie lernen:')
  await weiss.click()
  await expect(page.locator('.lerntext')).toHaveText('1 neue Karte in „Eigene Linien“ gespeichert.')
  await expect(page.getByRole('button', { name: 'Training starten (1)' })).toBeVisible()
})

/** Die Begrüßung steht am Computer im Reiter Training, am Handy über dem Brett */
const begruessung = (page: Page) => page.locator('.willkommen:visible')

test('Neue Nutzer sehen genau eine Begrüßung und keine leeren Bereiche', async ({ page }) => {
  await oeffnen(page)
  await expect(begruessung(page)).toHaveCount(1)
  await expect(begruessung(page).getByRole('button')).toHaveCount(3)
  await expect(begruessung(page).getByRole('button', { name: 'Beispiel ausprobieren' })).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.kacheln')).toHaveCount(0)
  await expect(page.locator('.eroeffnungen')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Sicherung speichern' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Sicherung einlesen' })).toBeVisible()
})

test('Das Beispiel startet sofort und führt danach zur eigenen Eröffnung', async ({ page }) => {
  test.setTimeout(60_000)
  await oeffnen(page)
  await begruessung(page).getByRole('button', { name: 'Beispiel ausprobieren' }).click()
  await warteAufNeu(page, '1. ?', 'e4')
  await expect(page.locator('cg-board')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.willkommen')).toHaveCount(0)

  // Die ganze Runde: sieben Züge zeigen, dann abfragen. Die Frage nennt die Züge davor.
  const antworten: Record<string, string> = {}
  for (let schritt = 1; schritt <= 14; schritt++) {
    await expect(page.locator('.fortschritt')).toContainText(`${schritt} / 14`)
    await expect(page.locator('.trainingsstatus')).toHaveText(/^(Was spielst du hier|Neuer Zug)/)
    const frage = (await page.locator('.frage .linie').textContent())!.trim()
    const neu = (await page.locator('.trainingsstatus').textContent())!.match(/Spiel (\S+) nach/)
    if (neu) antworten[frage] = neu[1]
    const vorher = frage.replace(/\d+\.+/g, ' ').replace(/[?…]/g, ' ').split(/\s+/).filter(Boolean)
    await spiele(page, vorher, antworten[frage])
  }
  await expect(page.getByRole('heading', { name: 'So geht es weiter' })).toBeVisible()
  await page.getByRole('button', { name: 'Eigene Züge eingeben' }).click()
  await expect(page.locator('.lerntext')).toHaveText(/^Spiel auf dem Brett die Züge deiner Eröffnung/)

  // Eigene Züge bleiben vom Beispiel getrennt, sonst wären sie beim Löschen des Beispiels weg
  await spiele(page, [], 'd4')
  await page.locator('.lernleiste').getByRole('button', { name: 'als Weiß' }).click()
  await expect(page.locator('.lerntext')).toHaveText('1 neue Karte in „Eigene Linien“ gespeichert.')
})

test('„Eigene Züge eingeben“ führt unter dem Brett weiter', async ({ page }) => {
  await oeffnen(page)
  await begruessung(page).getByRole('button', { name: 'Eigene Züge eingeben' }).click()
  await expect(page.locator('cg-board')).toBeInViewport({ ratio: 1 })
  await spiele(page, [], 'e4')
  await expect(page.locator('.lerntext')).toHaveText('Linie fertig? Dann wähle, welche Farbe du spielst:')
  await page.locator('.lernleiste').getByRole('button', { name: 'als Weiß' }).click()
  await expect(page.getByRole('button', { name: 'Training starten (1)' })).toBeVisible()
})

test('Der Explorer bietet ohne Anmeldung gleich den Knopf dafür', async ({ page }) => {
  await oeffnen(page)
  await page.getByRole('button', { name: 'Explorer' }).click()
  await expect(page.locator('.inhalt').getByRole('button', { name: 'Mit Lichess anmelden' }).locator('visible=true')).toHaveCount(1)
})

test('Ohne Anmeldung zeigt „Partien“ ein Schloss', async ({ page }) => {
  await oeffnen(page)
  await expect(page.getByRole('button', { name: /Partien/ }).locator('.schloss')).toBeVisible()
})

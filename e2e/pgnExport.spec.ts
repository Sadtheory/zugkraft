// E2E: Repertoire als PGN herunterladen, eigenes und geklautes
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { kartenAus, kartenImportieren, lichessNachstellen, menueOeffnen, oeffnen, partie } from './hilfen'

test('Eigenes Repertoire als PGN mit einem Kapitel pro Eröffnung', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await kartenImportieren(page, kartenAus('e4 e5 Nf3 Nc6 Bb5 a6 Ba4'.split(' '), 'white'))
  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()

  const download = page.waitForEvent('download')
  await menueOeffnen(page)
  await page.getByRole('button', { name: '↓ Als PGN-Datei' }).click()
  const datei = await download
  // Vorhandene Karten landen im Repertoire „Eigene Linien“ für Weiß
  expect(datei.suggestedFilename()).toBe('zugkraft-eigene-linien-weiss.pgn')
  const text = readFileSync(await datei.path(), 'utf-8')
  expect(text).toContain('[ChapterName "Ruy Lopez: Morphy Defense"]')
  expect(text.replace(/\s+/g, ' ')).toContain('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 *')
  await expect(page.getByText('PGN mit 1 Kapitel heruntergeladen.')).toBeVisible()
})

test('Geklautes Repertoire als PGN', async ({ page }) => {
  await lichessNachstellen(page, [
    partie('a1', 'e4 c5 Nf3 d6 d4 cxd4', 'white'),
    partie('a2', 'e4 e6 d4 d5 Nc3', 'white'),
  ])
  await oeffnen(page)
  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()
  await page.getByRole('button', { name: 'Von Spieler übernehmen' }).click()
  await page.getByPlaceholder('etwa DrNykterstein').fill('Testerin')
  await page.locator('form').getByRole('button', { name: 'Weiß', exact: true }).click()
  await page.getByRole('button', { name: 'Partien laden' }).click()
  await page.getByRole('slider').last().fill('1')

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '↓ Als PGN-Datei' }).click()
  const datei = await download
  expect(datei.suggestedFilename()).toBe('zugkraft-repertoire-von-testerin-weiss.pgn')
  const text = readFileSync(await datei.path(), 'utf-8')
  expect(text.match(/^\[ChapterName /gm)).toHaveLength(2)
  expect(text.replace(/\s+/g, ' ')).toContain('Testerin spielte hier e4')
})

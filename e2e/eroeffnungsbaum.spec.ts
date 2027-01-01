// E2E: Eröffnungsbaum links, eigenes Repertoire und geklautes Repertoire
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test } from '@playwright/test'
import { kartenAus, kartenImportieren, lichessNachstellen, oeffnen, partie } from './hilfen'

const name = (page: import('@playwright/test').Page, text: string) =>
  page.locator('.eroeffnungen button.name', { hasText: text }).first()

test('Klick auf einen Namen stellt die Linie aufs Brett und markiert den Zug rechts', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await kartenImportieren(page, kartenAus('e4 e5 Nf3 Nc6 Bb5 a6 Ba4'.split(' '), 'white'))
  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()

  // Nur Namen, keine Züge
  await expect(page.locator('.eroeffnungen')).toContainText("King's Pawn Game")
  await expect(page.locator('.eroeffnungen')).not.toContainText('1. e4')

  await name(page, 'Normal Variation').click()
  await name(page, 'Ruy Lopez').click()
  await name(page, 'Morphy Defense').click()
  await expect(page.locator('.zugliste .zug.aktiv')).toHaveText('a6')
  await expect(page.locator('.eroeffnungen .zeile.aktiv')).toContainText('Morphy Defense')
  await expect(page.locator('.rechts .halt.hier:visible')).toHaveAttribute('data-zug', 'e4 e5 Nf3 Nc6 Bb5 a6')
})

test('Beim Klauen stehen nur die gespielten Eröffnungen im Baum', async ({ page }) => {
  await lichessNachstellen(page, [
    partie('a1', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'white'),
    partie('a2', 'e4 e6 d4 d5 Nc3 Bb4', 'white'),
  ])
  await oeffnen(page)
  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()
  await page.getByRole('button', { name: 'Von Spieler übernehmen' }).click()
  await page.getByPlaceholder('etwa DrNykterstein').fill('Testerin')
  await page.locator('form').getByRole('button', { name: 'Weiß', exact: true }).click()
  await page.getByRole('button', { name: 'Partien laden' }).click()
  await page.getByRole('slider').last().fill('1')

  const baum = page.locator('.eroeffnungen')
  await expect(baum).toContainText('Eröffnungen von Testerin')
  await expect(baum).toContainText('Sicilian Defense')
  await expect(baum).toContainText('French Defense')
  await expect(baum).not.toContainText('Caro-Kann')
})

// E2E: das Liniennetz in Repertoire, Training und Partien
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { expect, test, type Page } from '@playwright/test'
import { kartenAus, kartenImportieren, lichessNachstellen, menueOeffnen, oeffnen, partie } from './hilfen'

const reiter = (page: Page, name: string) => page.getByRole('navigation', { name: 'Ansicht wählen' }).getByRole('button', { name })
const zuege = (page: Page) => page.locator('.zugliste button.zug')

/** Karten mehrerer Linien ohne Doppelte */
function repertoire(...linien: string[]) {
  const karten = new Map(linien.flatMap((l) => kartenAus(l.split(' '), 'white')).map((k) => [[...k.linie, k.san].join(' '), k]))
  return [...karten.values()]
}

test('Repertoire als Netz: Halt anklicken, Eröffnung wählen, zur Liste wechseln', async ({ page }) => {
  await oeffnen(page)
  await kartenImportieren(page, repertoire('e4 e5 Nf3 Nc6 Bb5', 'e4 e5 Nf3 d6 d4', 'e4 c5 Nf3'))
  await reiter(page, 'Repertoire').click()
  const netz = page.getByRole('group', { name: 'Liniennetz' }).locator('visible=true')

  await netz.getByRole('button', { name: '2. Nf3, fällig' }).first().click()
  await expect(zuege(page)).toHaveText(['e4', 'e5', 'Nf3'])
  await expect(netz.locator('.halt.hier')).toHaveAttribute('data-zug', 'e4 e5 Nf3')
  // Nach dem Klick kein Rahmen vom Browser
  await expect(netz.locator('.halt.hier')).toBeFocused()
  await expect(netz.locator('.halt.hier')).toHaveCSS('outline-style', 'none')

  // Offene Spiele und Sizilianisch haben verschiedene Linienfarben
  const farben = await netz.locator('path').evaluateAll((p) => new Set(p.map((x) => getComputedStyle(x).stroke)).size)
  expect(farben).toBe(2)
  await page.getByRole('group', { name: 'Eröffnungen' }).getByRole('button', { name: /Sizilianisch/ }).click()
  await expect(netz.locator('[data-zug="e4 c5"]')).toBeVisible()
  await expect(netz.locator('[data-zug="e4 e5"]')).toHaveCount(0)

  await page.getByRole('button', { name: 'Liste', exact: true }).click()
  await expect(page.locator('.baum .zug').first()).toBeVisible()
  await page.reload()
  await reiter(page, 'Repertoire').click()
  await expect(page.locator('.baum .zug').first()).toBeVisible()
})

test('Training zeigt die Linien von heute, aber nicht die Lösungen', async ({ page }) => {
  await oeffnen(page)
  await kartenImportieren(page, kartenAus(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'white', { gelernt: true }))
  const netz = page.locator('.heute').getByRole('group', { name: 'Liniennetz' })
  await expect(netz.locator('.halt text')).toHaveText(['Start', '?', 'e5', '?', 'Nc6', '?'])
  await netz.locator('[data-zug="e4 e5 Nf3"]').click()
  await expect(zuege(page)).toHaveText(['e4', 'e5'])
})

test('Partien zeigen, wo man vom Netz abgebogen ist', async ({ page }) => {
  await lichessNachstellen(page, [partie('p1', 'e4 e5 Nf3 Nc6 Bc4 Bc5', 'white')])
  await oeffnen(page)
  await expect(page.getByText('Testerin')).toBeVisible()
  await kartenImportieren(page, kartenAus(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'], 'white'))
  await reiter(page, 'Partien').click()
  await page.getByRole('button', { name: /^(Neu|Abgleichen)$/ }).click()
  const eintrag = page.locator('.befunde li').filter({ hasText: 'Bc4' })
  await expect(eintrag.locator('.umwegzug')).toHaveText('Bc4')
  await expect(eintrag.locator('.halt.hier')).toHaveAttribute('data-zug', 'e4 e5 Nf3 Nc6')
  await expect(eintrag.locator('.halt text').filter({ hasText: 'Bb5' })).toBeVisible()
})

test('Großes Netz: Eröffnung wählen, Tasten bleiben im Fenster, ein Halt schließt es', async ({ page }) => {
  await oeffnen(page)
  await kartenImportieren(page, repertoire('e4 e5 Nf3 Nc6 Bb5', 'e4 c5 Nf3'))
  await reiter(page, 'Repertoire').click()
  await page.getByRole('button', { name: 'Groß anzeigen' }).click()
  const fenster = page.getByRole('dialog', { name: 'Eigene Linien' })
  await fenster.getByRole('button', { name: /Sizilianisch/ }).click()
  await expect(fenster.locator('[data-zug="e4 e5"]')).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(zuege(page)).toHaveCount(0)
  await fenster.locator('[data-zug="e4 c5"]').click()
  await expect(fenster).toHaveCount(0)
  await expect(zuege(page)).toHaveText(['e4', 'c5'])

  await page.getByRole('button', { name: 'Groß anzeigen' }).click()
  await page.keyboard.press('Escape')
  await expect(fenster).toHaveCount(0)
})

test('Der weiche Rand zeigt, wo das Netz weitergeht', async ({ page }) => {
  await oeffnen(page)
  await kartenImportieren(page, repertoire('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3', 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O'))
  await reiter(page, 'Repertoire').click()
  const netz = page.locator('.netz:visible')
  await expect(netz).toHaveClass(/mehrrechts/)
  await expect(netz).not.toHaveClass(/mehrlinks/)
  await netz.evaluate((n) => (n.scrollLeft = n.scrollWidth))
  await expect(netz).toHaveClass(/mehrlinks/)
  await expect(netz).not.toHaveClass(/mehrrechts/)
})

test('Import und Export: offen im leeren Repertoire, sonst im Menü', async ({ page }) => {
  await oeffnen(page)
  await reiter(page, 'Repertoire').click()
  const importieren = page.getByRole('button', { name: '↥ Importieren' })
  await expect(importieren).toBeVisible()
  // Viele Linien, damit das Menü am Handy in eine eigene Zeile rutscht
  await kartenImportieren(page, repertoire('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3', 'e4 c5 c3 Nf6 e5 Nd5 d4', 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3', ...['a6', 'b6', 'd5', 'd6', 'g6', 'Nf6', 'Nc6', 'c6'].map((z) => `e4 ${z} Nc3`)))
  await reiter(page, 'Repertoire').click()
  await expect(importieren).toBeHidden()
  await menueOeffnen(page)
  await expect(importieren).toBeInViewport({ ratio: 1 })
  const [liste, spalte] = await Promise.all([page.locator('.eintraege').boundingBox(), page.locator('.leiste').boundingBox()])
  expect(liste!.x).toBeGreaterThanOrEqual(spalte!.x)
  expect(liste!.x + liste!.width).toBeLessThanOrEqual(spalte!.x + spalte!.width + 1)
  await page.locator('.kennzahlen').click()
  await expect(importieren).toBeHidden()
})

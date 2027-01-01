// E2E: das Liniennetz in Repertoire, Training und Partien
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { expect, test, type Page } from '@playwright/test'
import { kartenAus, kartenImportieren, lichessNachstellen, oeffnen, partie } from './hilfen'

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

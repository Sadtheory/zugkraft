// E2E: Lesbarkeit mit vielen Kapiteln, auf schmalen Handys und bei der Schriftgröße
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { expect, test, type Page } from '@playwright/test'
import { lichessNachstellen, menueOeffnen, oeffnen, trainingsReiter } from './hilfen'

// Zwölf Kapitel, die sich ab dem zweiten Zug unterscheiden
const ANTWORTEN = ['e5', 'c5', 'e6', 'c6', 'd5', 'd6', 'g6', 'Nf6', 'Nc6', 'b6', 'a6', 'h6']
const PGN = ANTWORTEN.map((zug, i) => `[Event "Kapitel ${i + 1}"]\n[Orientation "white"]\n[Result "*"]\n\n1. e4 ${zug} 2. d3 *\n`).join('\n')

async function vorschauOeffnen(page: Page) {
  await lichessNachstellen(page, [])
  await oeffnen(page)
  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()
  await page.getByRole('button', { name: '↥ Importieren' }).click()
  await page.locator('.import').getByRole('button', { name: 'PGN', exact: true }).click()
  await page.locator('.import input[type="file"]').setInputFiles({ name: 'viele.pgn', mimeType: 'text/plain', buffer: Buffer.from(PGN) })
}

/** Texte unter 14 px und Elemente, die rechts aus dem Bild ragen */
function maengel(page: Page) {
  return page.evaluate(() => {
    const breite = document.documentElement.clientWidth
    const liste: string[] = []
    for (const e of document.querySelectorAll<HTMLElement>('body *')) {
      const r = e.getBoundingClientRect()
      if (!r.width || !r.height || e.closest('.cg-wrap')) continue
      const text = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent!.trim()).join('')
      // Das Liniennetz scrollt in seinem eigenen Rahmen, nur der Rahmen selbst muss passen
      if (r.right > breite + 1 && !e.closest('.netz svg')) liste.push(`ragt hinaus: ${e.className} ${text}`)
      if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 1) liste.push(`abgeschnitten: ${e.textContent}`)
      if (text && parseFloat(getComputedStyle(e).fontSize) < 14) liste.push(`zu klein: ${text}`)
    }
    return liste
  })
}

test('Der Import bekommt den ganzen Reiter, und der Knopf zum Übernehmen bleibt sichtbar', async ({ page }) => {
  await vorschauOeffnen(page)
  const uebernehmen = page.getByRole('button', { name: /Karten übernehmen/ })
  await expect(page.locator('.kapitel .name')).toHaveCount(12)
  // Die Vorschau beginnt oben, der Knopf ist trotzdem schon da
  await expect(page.getByRole('heading', { name: 'Linien importieren' })).toBeInViewport()
  await expect(uebernehmen).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.repwahl')).toHaveCount(0)
  await uebernehmen.click()
  await page.getByRole('button', { name: 'Zum Repertoire' }).click()

  // Beim zweiten Import liegen die vorhandenen Kapitel nicht mehr darüber
  await expect(page.getByRole('group', { name: 'Kapitel' })).toBeVisible()
  await menueOeffnen(page)
  await page.getByRole('button', { name: '↥ Importieren' }).click()
  await expect(page.getByRole('heading', { name: 'Linien importieren' })).toBeInViewport()
  await expect(page.getByRole('group', { name: 'Kapitel' })).toHaveCount(0)
})

test('Viele Kapitel stehen in einer Auswahlliste, die auch filtert', async ({ page }) => {
  await vorschauOeffnen(page)
  await page.getByRole('button', { name: /Karten übernehmen/ }).click()
  await page.getByRole('button', { name: 'Zum Repertoire' }).click()

  const wahl = page.getByLabel('Kapitel wählen')
  await expect(wahl.locator('option')).toHaveCount(13)
  await wahl.selectOption({ index: 2 })
  await expect(page.locator('.kapitelinfo')).toContainText('Kapitel ab 1. e4 c5.')
  await wahl.selectOption({ index: 0 })
  await expect(page.locator('.kapitelinfo')).toHaveCount(0)
})

// Handys bringen verschieden breite Schriften mit, Verdana steht hier für eine breite
for (const schrift of ['', 'Verdana, "DejaVu Sans"'])
test(`Nichts ist abgeschnitten oder kleiner als 14 px${schrift && ', auch mit breiter Schrift'}`, async ({ page }, info) => {
  if (info.project.name === 'handy') await page.setViewportSize({ width: 360, height: 740 })
  await vorschauOeffnen(page)
  if (schrift) await page.addStyleTag({ content: `:root { font-family: ${schrift} !important }` })
  await expect(page.locator('.kapitel .name')).toHaveCount(12)
  expect(await maengel(page)).toEqual([])
  await page.getByRole('button', { name: /Karten übernehmen/ }).click()
  await page.getByRole('button', { name: 'Zum Repertoire' }).click()
  await page.locator('.repwahl').click()
  await expect(page.getByRole('region', { name: 'Bibliothek' })).toBeVisible()
  expect(await maengel(page)).toEqual([])
  for (const reiter of [/^Partien/, /^Explorer/]) {
    await page.getByRole('navigation', { name: 'Ansicht wählen' }).getByRole('button', { name: reiter }).click()
    expect(await maengel(page)).toEqual([])
  }
  await trainingsReiter(page).click()
  await expect(page.getByRole('button', { name: /Training starten/ })).toBeVisible()
  expect(await maengel(page)).toEqual([])
})

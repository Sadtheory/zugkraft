// E2E: Gruppen von Karten löschen, im Kartenbaum des Trainings und als Kapitel im Editor
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test, type Page } from '@playwright/test'
import { kartenAus, kartenImportieren, lichessNachstellen, oeffnen, spiele, type Testkarte } from './hilfen'

/** Mehrere Linien als Testkarten, doppelte Stellungen nur einmal */
function linien(...liste: [string, string][]): Testkarte[] {
  const gesehen = new Set<string>()
  return liste
    .flatMap(([zuege, eroeffnung]) => kartenAus(zuege.split(' '), 'white', { eroeffnung }))
    .filter((k) => {
      const s = k.linie.join(' ')
      if (gesehen.has(s)) return false
      gesehen.add(s)
      return true
    })
}

// 1. e4, 2. Nf3 und 3. d4 im Sizilianer, 2. d4 und 3. Nc3 im Franzosen: fünf Karten
const E4 = linien(['e4 c5 Nf3 d6 d4', 'Sicilian Defense: Open'], ['e4 e6 d4 d5 Nc3', 'French Defense: Classical Variation'])

/** Bestätigt den nächsten Rückfrage-Dialog und liefert seinen Text */
function bestaetigen(page: Page): Promise<string> {
  return new Promise((fertig) =>
    page.once('dialog', (d) => {
      fertig(d.message())
      void d.accept()
    }),
  )
}

const kartenZahl = (page: Page) => page.locator('.kachel').filter({ hasText: 'Karten' }).locator('.wert')

test('Eine Eröffnung im Kartenbaum löschen', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await kartenImportieren(page, E4)
  await expect(kartenZahl(page)).toHaveText('5')

  const frage = bestaetigen(page)
  await page.getByRole('button', { name: 'French Defense löschen' }).click()
  expect(await frage).toContain('„French Defense“ aus „Eigene Linien“ löschen?')
  expect(await frage).toContain('2 Karten verschwinden samt Lernstand.')

  await expect(kartenZahl(page)).toHaveText('3')
  await expect(page.locator('.ordnername', { hasText: 'French Defense' })).toHaveCount(0)
  await expect(page.locator('.ordnername', { hasText: 'Sicilian Defense' })).toBeVisible()

  // Nach dem Neuladen bleibt es dabei
  await page.reload()
  await expect(kartenZahl(page)).toHaveText('3')
})

test('Ein Repertoire löschen, gemeinsame Karten bleiben im anderen', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await kartenImportieren(page, E4)

  // Zweites Repertoire mit 1. e4 c5 2. Nf3, das teilt sich zwei Karten mit „Eigene Linien“
  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()
  await page.locator('.repwahl').click()
  const bib = page.getByRole('region', { name: 'Bibliothek' })
  await bib.getByRole('button', { name: '+ Repertoire' }).click()
  await bib.getByPlaceholder('etwa London-System').fill('Nur Sizilianisch')
  await bib.getByRole('button', { name: 'Anlegen' }).click()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByTitle('Zur Grundstellung').click()
  for (const [i, san] of ['e4', 'c5', 'Nf3'].entries()) {
    await page.evaluate(() => window.scrollTo(0, 0))
    await spiele(page, ['e4', 'c5', 'Nf3'].slice(0, i), san)
  }
  await page.getByRole('button', { name: 'Ins Repertoire übernehmen' }).click()
  await expect(page.locator('.repwahl')).toContainText('Nur Sizilianisch')

  await page.getByRole('button', { name: /^Training/ }).click()
  const frage = bestaetigen(page)
  await page.getByRole('button', { name: 'Eigene Linien löschen', exact: true }).click()
  expect(await frage).toContain('Repertoire „Eigene Linien“ löschen?')
  expect(await frage).toContain('3 Karten verschwinden samt Lernstand.')
  expect(await frage).toContain('2 Karten bleiben, weil sie auch in einem anderen Repertoire stehen.')

  await expect(kartenZahl(page)).toHaveText('2')
  await expect(page.locator('.ordner.repertoire > summary .ordnername')).toHaveText(['Nur Sizilianisch'])
})

test('Ein Kapitel im Editor mit allen Zügen löschen', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await kartenImportieren(page, E4)
  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()

  await page.getByRole('button', { name: /Vorschläge \(2\)/ }).click()
  await page.getByRole('button', { name: 'Alle anlegen' }).click()
  await page.getByRole('group', { name: 'Kapitel' }).getByRole('button', { name: 'French Defense' }).click()

  const frage = bestaetigen(page)
  await page.getByRole('button', { name: 'Mit Zügen löschen' }).click()
  expect(await frage).toContain('Kapitel „French Defense“ mit allen Zügen löschen?')
  expect(await frage).toContain('2 Karten verschwinden samt Lernstand.')

  await expect(page.locator('.repwahl')).toContainText('3 Karten')
  await expect(page.getByRole('group', { name: 'Kapitel' }).getByRole('button', { name: 'French Defense' })).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Kapitel' }).getByRole('button', { name: 'Sicilian Defense' })).toBeVisible()
})

test('Ein Kapitel samt Unterkapitel mit allen Zügen löschen', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await kartenImportieren(page, E4)
  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()
  await page.getByRole('button', { name: /Vorschläge \(2\)/ }).click()
  await page.getByRole('button', { name: 'Alle anlegen' }).click()
  const kapitel = page.getByRole('group', { name: 'Kapitel' })
  await kapitel.getByRole('button', { name: 'French Defense' }).click()
  await spiele(page, ['e4', 'e6'], 'd4')
  await page.getByRole('button', { name: '+ Kapitel ab hier' }).click()
  await page.getByPlaceholder('etwa gegen Sizilianisch').fill('Unterkapitel')
  await page.getByRole('button', { name: 'Anlegen', exact: true }).click()
  await kapitel.getByRole('button', { name: 'French Defense' }).click()

  const frage = bestaetigen(page)
  await page.getByRole('button', { name: 'Mit Zügen löschen' }).click()
  expect(await frage).toContain('Auch das Unterkapitel „Unterkapitel“ fällt weg.')
  await expect(page.locator('.repwahl')).toContainText('3 Karten')
  await expect(kapitel.getByRole('button', { name: 'French Defense' })).toHaveCount(0)
  await expect(kapitel.getByRole('button', { name: 'Unterkapitel' })).toHaveCount(0)
})

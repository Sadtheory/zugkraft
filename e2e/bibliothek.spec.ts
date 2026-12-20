// E2E: Bibliothek mit Ordnern, mehreren Repertoires, Kapiteln und Trainingsbereich
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test, type Page } from '@playwright/test'
import { kartenAus, kartenImportieren, lichessNachstellen, oeffnen, spiele, trainingsReiter, warteAufFrage, type Testkarte } from './hilfen'

/** Mehrere Linien als Testkarten, doppelte Stellungen nur einmal */
function linien(farbe: 'white' | 'black', ...liste: [string, string][]): Testkarte[] {
  const gesehen = new Set<string>()
  return liste
    .flatMap(([zuege, eroeffnung]) => kartenAus(zuege.split(' '), farbe, { eroeffnung }))
    .filter((k) => {
      const s = k.linie.join(' ')
      if (gesehen.has(s)) return false
      gesehen.add(s)
      return true
    })
}

const E4 = linien(
  'white',
  ['e4 c5 Nf3 d6 d4', 'Sicilian Defense: Open'],
  ['e4 e6 d4 d5 Nc3', 'French Defense: Classical Variation'],
)

/** Spielt eine Linie ab der Grundstellung. Oben bleibt das Brett frei von der Kopfzeile. */
async function linieSpielen(page: Page, zuege: string[]) {
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByTitle('Zur Grundstellung').click()
  for (let i = 0; i < zuege.length; i++) {
    await page.evaluate(() => window.scrollTo(0, 0))
    await spiele(page, zuege.slice(0, i), zuege[i])
  }
}

async function repertoireReiter(page: Page) {
  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()
}

test('Ordner und ein Experiment mit 1. d4 neben dem e4-Repertoire', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await kartenImportieren(page, E4)
  await repertoireReiter(page)

  // Vorhandene Karten stehen im Repertoire „Eigene Linien“ im festen Ordner „Weiß“
  await expect(page.locator('.repwahl')).toContainText('Weiß / Eigene Linien')
  await page.locator('.repwahl').click()
  const bib = page.getByRole('region', { name: 'Bibliothek' })
  await bib.getByRole('button', { name: '+ Ordner' }).click()
  await bib.getByPlaceholder('etwa Weiß 1. e4').fill('Experimente')
  await bib.getByRole('button', { name: 'Anlegen' }).click()
  await bib.getByRole('button', { name: '+ Repertoire' }).click()
  await bib.getByPlaceholder('etwa London-System').fill('London-System')
  await bib.locator('form select').selectOption({ label: 'Experimente' })
  await bib.getByRole('button', { name: 'Anlegen' }).click()
  await expect(page.locator('.repwahl')).toContainText('Experimente / London-System')

  // 1. d4 ist neu in diesem Repertoire, obwohl Weiß woanders 1. e4 spielt
  await linieSpielen(page, ['d4', 'd5', 'Bf4'])
  await expect(page.locator('.status')).toContainText('2 neue Züge für Weiß')
  await page.getByRole('button', { name: 'Ins Repertoire übernehmen' }).click()
  await expect(page.locator('.status')).toContainText('2 Züge neu in „London-System“')

  // Zurück zu „Eigene Linien“: Das Brett geht zur Grundstellung, 1. e4 ist unverändert
  await page.locator('.repwahl').click()
  await bib.locator('button.waehlen', { hasText: 'Eigene Linien' }).click()
  await expect(page.locator('.status')).toContainText('Grundstellung')
  await expect(page.locator('.repwahl')).toContainText(`${E4.length} Karten`)
})

test('Kapitel nach Lichess-Namen und Training nur für ein Kapitel', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await kartenImportieren(page, [...E4, ...linien('black', ['e4 c5 Nf3 d6', 'Sicilian Defense'])])
  await repertoireReiter(page)

  await page.getByRole('button', { name: /Vorschläge \(2\)/ }).click()
  await expect(page.locator('.vorschlaege li')).toHaveText(['Sicilian Defense ab 1. e4 c5', 'French Defense ab 1. e4 e6'])
  await page.getByRole('button', { name: 'Alle anlegen' }).click()
  const leiste = page.getByRole('group', { name: 'Kapitel' })
  await leiste.getByRole('button', { name: /Sicilian Defense/ }).click()
  await expect(page.locator('.kapitelinfo')).toContainText('Kapitel ab 1. e4 c5.')
  await expect(page.locator('.kennzahlen')).toContainText('2 Karten')

  // Training: nur die fälligen Karten des Kapitels
  await trainingsReiter(page).click()
  const wahl = page.locator('label.bereich select')
  await expect(wahl).toHaveValue('alle')
  await expect(page.getByRole('button', { name: /Training starten/ })).toHaveText(`Training starten (${E4.length + 2})`)
  const wert = await wahl.locator('option', { hasText: 'Sicilian Defense' }).getAttribute('value')
  await wahl.selectOption(wert!)
  await expect(page.getByRole('button', { name: /Training starten/ })).toHaveText('Training starten (2)')
  await page.getByRole('button', { name: /Training starten/ }).click()
  await warteAufFrage(page, '1. e4 c5 2. ?')
  // Zwei neue Karten: erst zeigen, dann abfragen, also vier Schritte
  await expect(page.locator('.fortschritt')).toContainText('1 / 4')

  // Die Wahl bleibt nach dem Neuladen erhalten
  await page.reload()
  await expect(page.locator('label.bereich select')).toHaveValue(wert!)
})

test('Zug aus einem anderen Repertoire zählt nicht als Fehler', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await kartenImportieren(page, E4.slice(0, 1))
  await repertoireReiter(page)
  await page.locator('.repwahl').click()
  const bib = page.getByRole('region', { name: 'Bibliothek' })
  await bib.getByRole('button', { name: '+ Repertoire' }).click()
  await bib.getByPlaceholder('etwa London-System').fill('London-System')
  await bib.getByRole('button', { name: 'Anlegen' }).click()
  await linieSpielen(page, ['d4'])
  await page.getByRole('button', { name: 'Ins Repertoire übernehmen' }).click()

  await trainingsReiter(page).click()
  await page.getByRole('button', { name: 'Training starten (2)' }).click()
  await warteAufFrage(page, '1. ?')
  const herkunft = (await page.locator('.herkunft').textContent()) ?? ''
  const fremderZug = herkunft.includes('London') ? 'e4' : 'd4'
  await page.evaluate(() => window.scrollTo(0, 0))
  await spiele(page, [], fremderZug)
  await expect(page.locator('.anderes')).toContainText(`${fremderZug} spielst du in`)
  // Nichts bewertet, die Frage bleibt offen
  await expect(page.locator('.zaehler')).toHaveText('0 · 0')
  await warteAufFrage(page, '1. ?')
})

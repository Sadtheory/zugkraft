// E2E: PGN-Datei in Windows-Kodierung, Kapitel aus der Datei oder Lichess-Namen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test, type Page } from '@playwright/test'
import { lichessNachstellen, oeffnen } from './hilfen'

/** Eine PGN-Datei so, wie ChessBase sie oft speichert: in Windows-Kodierung */
function windowsDatei(name: string, text: string) {
  return { name, mimeType: 'application/x-chess-pgn', buffer: Buffer.from(text, 'latin1') }
}

const MIT_KAPITELN = `[Event "Grünfeld-Indisch"]
[White "Abtauschvariante"]
[Black "7.Lc4 & 12.Dd2 Teil 1"]

1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. cxd5 Nxd5 5. e4 Nxc3 6. bxc3 Bg7 7. Bc4 c5 {Schwarz greift sofort das Zentrum an, größter Druck auf d4} *

[Event "Grünfeld-Indisch"]
[White "Russisches System"]
[Black "Größter Druck auf c4"]

1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. Nf3 Bg7 5. Qb3 dxc4 6. Qxc4 O-O *
`

const OHNE_KAPITEL = `[Event "?"]

1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. cxd5 (4. Nf3 Bg7 5. Qb3 dxc4 6. Qxc4 O-O) (4. Bf4 Bg7 5. e3 c5) 4... Nxd5 5. e4 Nxc3 6. bxc3 Bg7 *
`

/** Öffnet den PGN-Import im Repertoire-Reiter und wählt die Datei */
async function pgnWaehlen(page: Page, datei: ReturnType<typeof windowsDatei>) {
  await page.getByRole('button', { name: 'Repertoire', exact: true }).click()
  await page.getByRole('button', { name: '↥ Importieren' }).click()
  await page.getByRole('group', { name: 'Quelle' }).getByRole('button', { name: 'PGN' }).click()
  await page.locator('.import input[type="file"]').setInputFiles(datei)
}

test('Kapitel einer PGN in Windows-Kodierung werden Kapitel im Repertoire', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await pgnWaehlen(page, windowsDatei('grünfeld.pgn', MIT_KAPITELN))

  // Umlaute sind richtig, und das gemeinsame Event ist kein Kapitelname
  const ABTAUSCH = 'Abtauschvariante: 7.Lc4 & 12.Dd2 Teil 1'
  const RUSSE = 'Russisches System: Größter Druck auf c4'
  await expect(page.locator('.kapitel .name')).toHaveText([ABTAUSCH, RUSSE])
  // Alle Kapitel auf einmal als Schwarz
  await page.getByLabel('Farbe für alle Kapitel').selectOption('black')
  await expect(page.getByLabel(`Farbe für ${ABTAUSCH}`)).toHaveValue('black')
  await expect(page.getByLabel(`Farbe für ${RUSSE}`)).toHaveValue('black')
  // Ein Kapitel abwählen und mit "Alle" wieder dazunehmen
  await page.getByRole('checkbox', { name: ABTAUSCH, exact: true }).uncheck()
  await expect(page.getByLabel('Alle 2 Kapitel')).not.toBeChecked()
  await page.getByLabel('Alle 2 Kapitel').check()
  await expect(page.getByRole('checkbox', { name: ABTAUSCH, exact: true })).toBeChecked()
  await expect(page.getByText('2 Kapitel der PGN als Kapitel im Repertoire anlegen')).toBeVisible()
  await expect(page.getByText('Die Karten werden nach diesen Kapiteln aufgeteilt')).toBeVisible()
  await page.getByRole('button', { name: /Karten übernehmen/ }).click()
  await expect(page.getByText('2 Kapitel aus der PGN angelegt.')).toBeVisible()
  await page.getByRole('button', { name: 'Zum Repertoire' }).click()

  const kapitel = page.getByRole('group', { name: 'Kapitel' })
  await expect(kapitel.getByRole('button', { name: /Abtauschvariante: 7\.Lc4 & 12\.Dd2 Teil 1/ })).toBeVisible()
  await expect(kapitel.getByRole('button', { name: /Russisches System: Größter Druck auf c4/ })).toBeVisible()

  // Im Training stehen beide Kapitel getrennt, der gemeinsame Stamm ohne Kapitel
  await page.getByRole('button', { name: /^Training/ }).click()
  const namen = page.locator('.ordner.kapitel > summary .ordnername')
  await expect(namen).toHaveText(['Abtauschvariante: 7.Lc4 & 12.Dd2 Teil 1', 'Russisches System: Größter Druck auf c4', 'Ohne Kapitel'])
})

test('Eine PGN ohne Kapitel wird nach Lichess-Namen aufgeteilt', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await pgnWaehlen(page, windowsDatei('grünfeld.pgn', OHNE_KAPITEL))

  await page.getByLabel(/^Farbe für/).selectOption('black')
  await expect(page.getByText('Die PGN hat keine Kapitel.')).toBeVisible()
  await page.getByRole('button', { name: /Karten übernehmen/ }).click()
  await page.getByRole('button', { name: 'Zum Repertoire' }).click()

  await page.getByRole('button', { name: /^Training/ }).click()
  const gruenfeld = page.locator('details.ordner.eroeffnung', { has: page.locator(':scope > summary .ordnername', { hasText: /^Grünfeld Defense$/ }) })
  await gruenfeld.locator(':scope > summary').click()
  // Abtausch, Russe und Läufer f4 haben bei Lichess eigene Namen und stehen getrennt
  const varianten = gruenfeld.locator('.ordner.variante > summary .ordnername')
  await expect(varianten).toHaveCount(5)
  expect((await varianten.allTextContents()).sort()).toEqual([
    'Brinckmann Attack',
    'Exchange Variation',
    'Hauptlinie',
    'Russian Variation',
    'Three Knights Variation',
  ])
})

const OHNE_NAMEN = `[Event "Grünfeld-Indisch"]
[White "N/A"]
[Black "N/A"]

1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. cxd5 Nxd5 5. e4 Nxc3 6. bxc3 Bg7 7. Bc4 c5 *

[Event "Grünfeld-Indisch"]
[White "N/A"]
[Black "N/A"]

1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. Nf3 Bg7 5. Qb3 dxc4 *
`

test('Kapitel ohne Namen benennt Lichess, und man kann sie umbenennen', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await pgnWaehlen(page, windowsDatei('Grünfeld-Indisch.pgn', OHNE_NAMEN))

  // Statt "N/A: N/A" stehen die Lichess-Namen der Hauptlinien da
  await expect(page.locator('.kapitel .name')).toHaveText([
    'Grünfeld Defense: Exchange Variation, Classical Variation',
    'Grünfeld Defense: Russian Variation',
  ])
  await expect(page.locator('.kapitel .herkunft')).toHaveCount(2)
  await expect(page.getByText('2 Kapitel haben in der Datei keinen Namen.')).toBeVisible()

  // Das zweite Kapitel umbenennen
  await page.getByRole('button', { name: 'Grünfeld Defense: Russian Variation umbenennen' }).click()
  const feld = page.getByLabel('Name für Kapitel 2')
  await feld.fill('Russe mit 7.e4')
  await feld.press('Enter')
  await expect(page.locator('.kapitel .name')).toHaveText(['Grünfeld Defense: Exchange Variation, Classical Variation', 'Russe mit 7.e4'])
  await expect(page.locator('.kapitel .herkunft')).toHaveCount(1)

  await page.getByLabel('Farbe für alle Kapitel').selectOption('black')
  await expect(page.getByText('2 Kapitel der PGN als Kapitel im Repertoire anlegen')).toBeVisible()
  await page.getByRole('button', { name: /Karten übernehmen/ }).click()
  await page.getByRole('button', { name: 'Zum Repertoire' }).click()

  await page.getByRole('button', { name: /^Training/ }).click()
  await expect(page.locator('.ordner.kapitel > summary .ordnername')).toHaveText([
    'Grünfeld Defense: Exchange Variation, Classical Variation',
    'Russe mit 7.e4',
    'Ohne Kapitel',
  ])
})

test('Weiß und Schwarz sind feste Ordner, der Import schlägt den Ordner der Farbe vor', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await pgnWaehlen(page, windowsDatei('Grünfeld-Indisch.pgn', MIT_KAPITELN))

  // Als Weiß schlägt der Import den Ordner „Weiß“ vor, als Schwarz den Ordner „Schwarz“
  const ordner = page.getByLabel('Im Ordner')
  await expect(ordner.locator('option')).toHaveText(['Weiß', 'Schwarz', 'Kein Ordner'])
  await expect(ordner.locator('option:checked')).toHaveText('Weiß')
  await page.getByLabel('Farbe für alle Kapitel').selectOption('black')
  await expect(ordner.locator('option:checked')).toHaveText('Schwarz')
  await page.getByRole('button', { name: /Karten übernehmen/ }).click()
  await page.getByRole('button', { name: 'Zum Repertoire' }).click()
  await expect(page.locator('.repwahl')).toContainText('Schwarz / Grünfeld-Indisch')

  // In der Bibliothek stehen beide Ordner, löschen lassen sie sich nicht
  await page.locator('.repwahl').click()
  const bib = page.getByRole('region', { name: 'Bibliothek' })
  await expect(bib.locator('.mappenname')).toHaveText([/Weiß/, /Schwarz/])
  await bib.getByRole('button', { name: 'Ordner Weiß bearbeiten' }).click()
  await expect(bib.getByRole('button', { name: 'Löschen' })).toHaveCount(0)

  // Im Training erscheint nur der Ordner mit Karten
  await page.getByRole('button', { name: /^Training/ }).click()
  await expect(page.locator('.ordner.mappe > summary .ordnername')).toHaveText(['Schwarz'])
  await expect(page.locator('.ordner.repertoire > summary .ordnername')).toHaveText(['Grünfeld-Indisch'])
})

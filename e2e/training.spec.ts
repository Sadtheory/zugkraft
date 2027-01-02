// E2E: Trainingsrunde mit neuen Karten, Fehlern, Pfeilen, Weiter-Karte und Tageslimit
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test } from '@playwright/test'
import { Chess } from 'chess.js'
import { kartenAus, kartenImportieren, lichessNachstellen, linieSpeichern, oeffnen, trainingsReiter, warteAufFrage, warteAufNeu, ziehe } from './hilfen'

test.beforeEach(async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
})

test('Neue Karten erst zeigen, dann abfragen, mit Fehler und Pfeilen', async ({ page }) => {
  await linieSpeichern(page, ['e4', 'e5', 'Nf3'], 'white')
  await expect(trainingsReiter(page).locator('.zahl.neu')).toHaveText('+2')
  await page.getByRole('button', { name: /Training starten/ }).click()

  const status = page.locator('.trainingsstatus')
  const banner = page.locator('.fehlerbanner')
  const fortschritt = page.locator('.fortschritt')

  // Neue Karte: grüner Pfeil, grünes Banner, nachspielen
  await warteAufNeu(page, '1. ?', 'e4')
  await expect(banner).toHaveText('Neuer Zug: e4')
  await expect(banner).toHaveClass(/neu/)
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(1)
  await expect(fortschritt).toContainText('1 / 4')
  // Ein anderer Zug wird zurückgenommen, ohne Bewertung
  // Erst warten, bis d4 auf dem Brett steht, dann bis es zurückgenommen ist
  await ziehe(page, 'd2', 'd4')
  await expect(page.locator('.zugliste button.zug')).toHaveCount(1)
  await expect(page.locator('.zugliste button.zug')).toHaveCount(0)
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(1)
  await warteAufNeu(page, '1. ?', 'e4')
  await expect(page.locator('.zaehler')).toHaveText('0 · 0')
  await ziehe(page, 'e2', 'e4')
  await expect(status).toHaveText('Gemerkt: e4. Abgefragt wird er am Ende der Runde.')

  await warteAufNeu(page, '1. e4 e5 2. ?', 'Nf3')
  await ziehe(page, 'g1', 'f3')
  await expect(status).toHaveText('Gemerkt: Nf3. Abgefragt wird er am Ende der Runde.')

  // Jetzt die echte Abfrage ohne Pfeil. Falscher Zug: Hinweis, danach roter und grüner Pfeil
  await warteAufFrage(page, '1. ?')
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(0)
  await ziehe(page, 'd2', 'd4')
  await expect(banner).toHaveText('Nicht ganz, richtig ist e4')
  await expect(banner).toHaveText('Zieh jetzt e4')
  await expect(status).toHaveClass(/schlecht/)
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(2)

  // Richtig nachziehen, dann geht es von selbst weiter
  await ziehe(page, 'e2', 'e4')
  await expect(status).toHaveText('Richtig! e4')
  await warteAufFrage(page, '1. e4 e5 2. ?')
  await ziehe(page, 'g1', 'f3')
  await expect(status).toHaveText('Richtig! Nf3')

  // Die falsch beantwortete Karte kommt am Ende noch einmal, ohne erneutes Zeigen
  await warteAufFrage(page, '1. ?')
  await expect(status).toHaveText('Was spielst du hier? Zieh auf dem Brett.')
  await ziehe(page, 'e2', 'e4')
  await expect(page.getByRole('heading', { name: 'Runde geschafft' })).toBeVisible()
  await expect(page.locator('.ergebnis')).toContainText('2 neue Züge gelernt.')
  await expect(page.locator('.tageslimit')).toContainText('Heute 2 neu gelernt.')

  // Rückblick: Die falsch beantwortete Karte steht in einer Liste, ein Klick zeigt sie mit Pfeil
  const fehler = page.locator('.rundenfehler li')
  await expect(page.locator('.rundenfehler h3')).toHaveText('Das hattest du falsch')
  await expect(fehler).toHaveCount(1)
  await expect(fehler).toContainText('1. ?')
  await expect(fehler.locator('.richtig')).toHaveText('e4')
  await expect(fehler.locator('.gespielt')).toHaveText('statt d4')
  // Das Netz der Runde markiert denselben Zug mit einem Kreuz
  const netz = page.locator('.rundenfehler .netz')
  await expect(netz.locator('.halt.falsch')).toHaveAttribute('data-zug', 'e4')
  await expect(netz.locator('[data-zug="e4 e5 Nf3"]')).toBeVisible()
  await netz.locator('.halt.falsch').click()
  await expect(page.locator('.zugliste button.zug.zukunft')).toHaveText('e4')
  await fehler.getByRole('button').click()
  // Die Stellung vor dem Zug steht auf dem Brett, der richtige Zug wartet hinter „Vor“
  await expect(page.locator('.zugliste button.zug.zukunft')).toHaveText('e4')
  await expect(page.locator('svg.cg-shapes line')).toHaveCount(1)
})

test('Weiter-Karte mit Erklärung mitten auf dem Brett', async ({ page }) => {
  await kartenImportieren(page, [
    ...kartenAus(['e4', 'e5', 'Nf3'], 'white', { gelernt: true }).map((k) => ({
      ...k,
      kommentar: k.san === 'e4' ? 'Der Königsbauer besetzt das Zentrum.' : 'Der Springer greift e5 an.',
    })),
  ])
  await page.getByRole('button', { name: /Training starten/ }).click()

  await warteAufFrage(page, '1. ?')
  await ziehe(page, 'e2', 'e4')
  const karte = page.locator('.weiterkarte')
  await expect(karte).toContainText('Der Königsbauer besetzt das Zentrum.')
  // Ohne Scrollen sichtbar, auch am Handy
  await expect(karte).toBeInViewport()

  // Weiter mit Enter. Die Variante läuft weiter, ohne dass 1. e4 neu vorgespielt wird
  await page.keyboard.press('Enter')
  await expect(karte).toBeHidden()
  await warteAufFrage(page, '1. e4 e5 2. ?')
  // Nur 1... e5 kam neu dazu, 1. e4 stand schon
  await expect(page.locator('.zugliste button.zug')).toHaveText(['e4', 'e5'])

  // Weiter per Klick oder Tipp auf die Karte
  await ziehe(page, 'g1', 'f3')
  await expect(karte).toContainText('Der Springer greift e5 an.')
  await page.locator('.weiterschleier').click()
  await expect(page.getByRole('heading', { name: 'Runde geschafft' })).toBeVisible()
})

test('Tageslimit für neue Karten, Wiederholungen kommen immer', async ({ page }) => {
  // Eine lange Linie mit 25 eigenen Zügen für Weiß, dazu eine schon geübte Karte für Schwarz
  const brett = new Chess()
  const linie: string[] = []
  for (let i = 0; i < 50; i++) {
    const zuege = brett.moves()
    const zug = zuege[(i * 7) % zuege.length]
    brett.move(zug)
    linie.push(zug)
  }
  await kartenImportieren(page, [...kartenAus(linie, 'white'), { farbe: 'black', linie: ['e4'], san: 'c5', gelernt: true }])

  const reiter = trainingsReiter(page)
  const starten = page.getByRole('button', { name: /Training starten/ })
  await expect(reiter.locator('.zahl:not(.neu)')).toHaveText('1')
  await expect(reiter.locator('.zahl.neu')).toHaveText('+20')
  await expect(starten).toHaveText('Training starten (21)')
  await expect(page.locator('.tageslimit')).toContainText('5 weitere neue Karten warten auf die nächsten Tage.')

  // Limit ändern, die Wahl bleibt nach dem Neuladen
  await page.locator('.tageslimit select').selectOption('5')
  await expect(reiter.locator('.zahl.neu')).toHaveText('+5')
  await expect(starten).toHaveText('Training starten (6)')
  await page.reload()
  await expect(page.locator('.tageslimit select')).toHaveValue('5')
  await expect(page.getByRole('button', { name: /Training starten/ })).toHaveText('Training starten (6)')

  // Ohne Limit kommt alles
  await page.locator('.tageslimit select').selectOption('0')
  await expect(page.getByRole('button', { name: /Training starten/ })).toHaveText('Training starten (26)')
})

test('Beenden gleich nach einer Antwort führt zurück zur Übersicht', async ({ page }) => {
  await linieSpeichern(page, ['e4', 'e5', 'Nf3'], 'white')
  const start = page.getByRole('button', { name: /Training starten/ })
  const beenden = page.getByRole('button', { name: 'Beenden', exact: true })
  const status = page.locator('.trainingsstatus')
  await start.click()
  await warteAufNeu(page, '1. ?', 'e4')
  await ziehe(page, 'e2', 'e4')
  await warteAufNeu(page, '1. e4 e5 2. ?', 'Nf3')
  await ziehe(page, 'g1', 'f3')
  await warteAufFrage(page, '1. ?')
  await ziehe(page, 'd2', 'd4')
  await expect(status).toHaveText(/Nicht ganz/)
  await beenden.click()
  await expect(start).toBeVisible()
  // Länger als die Pause nach einer Antwort: Der nächste Schritt darf nicht mehr kommen
  await page.waitForTimeout(1300)
  await expect(start).toBeVisible()

  await start.click()
  await warteAufNeu(page, '1. e4 e5 2. ?', 'Nf3')
  await ziehe(page, 'g1', 'f3')
  await expect(status).toHaveText(/Gemerkt/)
  await beenden.click()
  await page.waitForTimeout(1600)
  await expect(page.getByText('Runde geschafft')).toHaveCount(0)
  await expect(start).toBeVisible()
})

test('Zurückblättern gleich nach einem falschen Zug verschiebt die Frage nicht', async ({ page }) => {
  await kartenImportieren(page, kartenAus(['e4', 'e5', 'Nf3'], 'white', { gelernt: true }).slice(1))
  await page.getByRole('button', { name: /Training starten/ }).click()
  await warteAufFrage(page, '1. e4 e5 2. ?')
  const banner = page.locator('.fehlerbanner')
  await ziehe(page, 'f1', 'c4')
  await expect(banner).toHaveText('Zieh jetzt Nf3')
  // Noch ein falscher Zug in der Korrektur, dann sofort zurück und wieder vor
  await ziehe(page, 'b1', 'c3')
  await expect(page.locator('.zugliste button.zug')).toHaveCount(3)
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(900)
  await expect(page.locator('.zugliste button.zug')).toHaveCount(2)
  await ziehe(page, 'g1', 'f3')
  await expect(page.locator('.trainingsstatus')).toHaveText('Richtig! Nf3')
})

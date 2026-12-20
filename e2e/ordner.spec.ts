// E2E: Kartenordner und gezieltes Üben
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test } from '@playwright/test'
import { kartenAus, kartenImportieren, lichessNachstellen, oeffnen } from './hilfen'

test('Ordner zeigen Eröffnungen, „Üben“ fragt nur diesen Ordner ab', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  // Alle Karten erst morgen fällig: Üben muss trotzdem gehen
  const morgen = new Date(Date.now() + 86_400_000)
  await kartenImportieren(page, [
    ...kartenAus(['e4', 'c5', 'Nf3', 'd6'], 'black', { eroeffnung: 'Sicilian Defense: Najdorf Variation', faellig: morgen }),
    ...kartenAus(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'white', { eroeffnung: 'Ruy Lopez', faellig: morgen }),
  ])
  await expect(page.locator('.nichtsfaellig')).toContainText('Gerade nichts fällig')
  await expect(page.locator('.nichtsfaellig')).toContainText('Die nächste Wiederholung ist morgen fällig.')

  const ordner = page.locator('details.ordner')
  await expect(ordner.locator('summary .ordnername')).toContainText(['Weiß', 'Eigene Linien', 'Ruy Lopez', 'Schwarz', 'Eigene Linien', 'Sicilian Defense'])

  // Unterordner aufklappen und die Variante sehen
  const sizilianisch = ordner.filter({ has: page.locator(':scope > summary', { hasText: 'Sicilian Defense' }) })
  await sizilianisch.locator(':scope > summary .ordnername').click()
  await expect(sizilianisch.locator('.ordnername', { hasText: 'Najdorf Variation' })).toBeVisible()

  await sizilianisch.locator(':scope > summary .ueben').click()
  await expect(page.locator('.vorbereitung')).toHaveText('Gezielt üben: Sicilian Defense')
  // Zwei neue Karten: erst zeigen, dann abfragen, also vier Schritte
  await expect(page.locator('.fortschritt')).toContainText('1 / 4')
  await expect(page.locator('.frage .linie')).toHaveText('1. e4 ?')
})

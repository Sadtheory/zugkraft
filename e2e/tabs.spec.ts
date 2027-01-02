// E2E: Zwei offene Tabs überschreiben sich nicht gegenseitig
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { expect, test } from '@playwright/test'
import { lichessNachstellen, linieSpeichern, oeffnen, trainingsReiter } from './hilfen'

test('Ein Tab übernimmt, was der andere gespeichert hat', async ({ page, context }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  await linieSpeichern(page, ['e4'], 'white')
  const zweiter = await context.newPage()
  await lichessNachstellen(zweiter)
  await oeffnen(zweiter)
  await expect(trainingsReiter(zweiter).locator('.zahl.neu')).toHaveText('+1')

  await linieSpeichern(page, ['e4', 'e5', 'Nf3'], 'white')
  await expect(trainingsReiter(zweiter).locator('.zahl.neu')).toHaveText('+2')
  await linieSpeichern(zweiter, ['e4', 'c5', 'c3'], 'white')
  await expect(trainingsReiter(page).locator('.zahl.neu')).toHaveText('+3')

  // Alle drei Karten stehen im gespeicherten Repertoire
  const karten = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((fertig) => {
      const anfrage = indexedDB.open('zugkraft')
      anfrage.onsuccess = () => fertig(anfrage.result)
    })
    const reps = await new Promise<{ kartenIds: string[] }[]>((fertig) => {
      const anfrage = db.transaction('repertoires').objectStore('repertoires').getAll()
      anfrage.onsuccess = () => fertig(anfrage.result)
    })
    db.close()
    return reps.map((r) => r.kartenIds.length)
  })
  expect(karten).toEqual([3])
})

// E2E: Datenschutz und Lizenzen über die Fußzeile und direkte Adressen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { expect, test } from '@playwright/test'
import { lichessNachstellen, oeffnen } from './hilfen'

test('Fußzeile öffnet die Seiten, Escape führt zurück zur App', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)

  await page.getByRole('link', { name: 'Datenschutz' }).click()
  const seite = page.getByRole('dialog', { name: 'Datenschutz' })
  await expect(seite).toBeVisible()
  await expect(seite.getByText('setzt keine Cookies')).toBeVisible()
  await expect(seite.getByRole('link', { name: 'sad.melody@gmx.de' }).first()).toHaveAttribute('href', 'mailto:sad.melody@gmx.de')
  await expect(seite.getByText(/fehlt\]/)).toHaveCount(0)
  await expect(seite.getByText('Cynthia Kraft, erreichbar per E-Mail')).toBeVisible()

  await seite.getByRole('link', { name: 'Lizenzen' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Lizenzen' })).toBeVisible()
  await expect(page.getByText('gehört aber nicht zu Lichess')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).not.toHaveURL(/#/)
  await expect(page.getByRole('button', { name: 'Training' })).toBeVisible()
})

test('Lizenzen sind direkt erreichbar und nennen Quellcode und Lizenztexte', async ({ page }) => {
  await lichessNachstellen(page)
  await page.goto('/#lizenzen')
  const seite = page.getByRole('dialog', { name: 'Lizenzen' })
  await expect(seite).toBeVisible()
  await expect(seite.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', /github\.com\/Sadtheory\/zugkraft/)

  await seite.locator('summary').first().click()
  await expect(seite.getByText('Jeff Hlywa')).toBeVisible()

  await seite.getByRole('button', { name: '← Zurück zur App' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

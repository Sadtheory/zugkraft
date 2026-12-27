// E2E: Links zum Schwesterprojekt Schlagkraft
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { expect, test } from '@playwright/test'
import { lichessNachstellen, oeffnen } from './hilfen'

const ADRESSE = 'https://sadtheory.github.io/schlagkraft/'

test('Fußzeile und Partien-Reiter verlinken Schlagkraft in einem neuen Tab', async ({ page }) => {
  await lichessNachstellen(page, [])
  await oeffnen(page)
  const fuss = page.locator('footer').getByRole('link', { name: 'Schlagkraft' })
  await expect(fuss).toHaveAttribute('href', ADRESSE)
  await expect(fuss).toHaveAttribute('target', '_blank')

  await page.getByRole('button', { name: 'Partien', exact: true }).click()
  const hinweis = page.locator('.schwester')
  await expect(hinweis.getByRole('link', { name: 'Schlagkraft' })).toHaveAttribute('href', ADRESSE)
  await expect(hinweis).toBeVisible()
})

// E2E: Farbwelten wählen, merken und in jeder gut lesen können
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { expect, test, type Page } from '@playwright/test'
import { kartenAus, kartenImportieren, lichessNachstellen, menueOeffnen, oeffnen, partie, trainingsReiter } from './hilfen'

const waehle = (page: Page, name: string) => page.getByRole('group', { name: 'Farbwelt' }).getByRole('button', { name }).click()

/** Texte mit weniger als 4,5:1 Kontrast zu ihrem Hintergrund. Das Logo liegt auf einem Verlauf, den das nicht messen kann. */
function schwacheTexte(page: Page) {
  return page.evaluate(() => {
    const flaeche = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    // Der Browser rechnet jede Farbe um, auch color-mix
    const rgba = (farbe: string) => {
      flaeche.clearRect(0, 0, 1, 1)
      flaeche.fillStyle = farbe
      flaeche.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = flaeche.getImageData(0, 0, 1, 1).data
      return [r, g, b, a / 255]
    }
    const hell = (f: number[]) => {
      const [r, g, b] = f.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const ueber = (oben: number[], unten: number[]) => unten.slice(0, 3).map((v, i) => oben[i] * oben[3] + v * (1 - oben[3]))
    const liste = new Set<string>()
    for (const e of document.querySelectorAll<HTMLElement>('body *')) {
      const text = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent!.trim()).join('')
      if (!text || !e.getClientRects().length || e.closest('.cg-wrap, .logo, :disabled, option')) continue
      const schichten: number[][] = []
      for (let p: HTMLElement | null = e; p; p = p.parentElement) {
        const c = rgba(getComputedStyle(p).backgroundColor)
        if (c[3] > 0) schichten.push(c)
        if (c[3] === 1) break
      }
      const hinten = schichten.reverse().reduce((unten, oben) => ueber(oben, unten), rgba(getComputedStyle(document.documentElement).backgroundColor))
      const vorne = ueber(rgba(getComputedStyle(e).color), hinten)
      const [a, b] = [hell(vorne), hell(hinten)].sort((x, y) => y - x)
      const kontrast = (a + 0.05) / (b + 0.05)
      if (kontrast < 4.45) liste.add(`${kontrast.toFixed(1)} ${e.className} ${text.slice(0, 30)}`)
    }
    return [...liste]
  })
}

test('Petrol ist Standard, eine andere Wahl bleibt nach dem Neuladen', async ({ page }) => {
  await lichessNachstellen(page)
  await oeffnen(page)
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-farbwelt', 'petrol')
  await expect(html).toHaveCSS('background-color', 'rgb(24, 36, 42)')

  await waehle(page, 'Nebel')
  await expect(html).toHaveCSS('background-color', 'rgb(205, 216, 214)')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#cdd8d6')

  // Schon das kleine Skript im Kopf setzt die Wahl, ohne dass die App geladen ist
  await page.route(/\/src\/main\.ts|\/assets\/index-.*\.js/, (route) => route.abort())
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(html).toHaveAttribute('data-farbwelt', 'nebel')
})

test('Ein unbekannter gespeicherter Wert fällt auf Petrol zurück', async ({ page }) => {
  await lichessNachstellen(page)
  await page.addInitScript(() => localStorage.setItem('zugkraft-farbwelt', 'kaputt'))
  await oeffnen(page)
  await expect(page.locator('html')).toHaveAttribute('data-farbwelt', 'petrol')
})

for (const name of ['Petrol', 'Nachtblau', 'Nebel']) {
  test(`${name}: Alle Texte haben genug Kontrast`, async ({ page }) => {
    await lichessNachstellen(page, [partie('abc12345', 'e4 e5 Nf3 Nc6 Bc4 Nf6', 'white')])
    await oeffnen(page)
    await waehle(page, name)
    await page.mouse.move(0, 0)
    // Übergänge abschalten, sonst misst man mitten im Farbwechsel
    await page.addStyleTag({ content: '* { transition: none !important }' })
    expect.soft(await schwacheTexte(page)).toEqual([])

    await kartenImportieren(page, kartenAus(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'], 'white', { gelernt: true, vergessen: 3 }))
    expect.soft(await schwacheTexte(page)).toEqual([])

    const nav = page.getByRole('navigation', { name: 'Ansicht wählen' })
    await nav.getByRole('button', { name: 'Repertoire' }).click()
    await page.locator('.repwahl').click()
    await expect(page.getByRole('region', { name: 'Bibliothek' })).toBeVisible()
    expect.soft(await schwacheTexte(page)).toEqual([])
    await menueOeffnen(page)
    expect.soft(await schwacheTexte(page)).toEqual([])
    await page.getByRole('button', { name: '↥ Importieren' }).click()
    expect.soft(await schwacheTexte(page)).toEqual([])

    await nav.getByRole('button', { name: /^Partien/ }).click()
    await expect(page.getByRole('button', { name: 'War Absicht' })).toBeVisible()
    expect.soft(await schwacheTexte(page)).toEqual([])
    await nav.getByRole('button', { name: /^Explorer/ }).click()
    expect.soft(await schwacheTexte(page)).toEqual([])

    await trainingsReiter(page).click()
    await page.getByRole('button', { name: /Training starten/ }).click()
    await expect(page.locator('.trainingsstatus')).toBeVisible()
    expect.soft(await schwacheTexte(page)).toEqual([])
  })
}

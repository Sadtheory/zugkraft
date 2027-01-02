// Tests: Eröffnungsbaum nach Lichess-Namen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import namen from '../src/daten/eroeffnungen.json'
import { aktuellerName, baueNamensbaum, kurzName, stellungenVorrechnen, type Namensknoten, type Zugknoten } from '../src/lernen/namensbaum'

/** Baut einen Zugbaum aus Linien wie "e4 c5 Nf3" */
function zugbaum(...linien: string[]): Zugknoten {
  const wurzel: Zugknoten = { san: '', kinder: [] }
  for (const linie of linien) {
    let k = wurzel
    for (const san of linie.split(' ')) {
      let kind = k.kinder.find((c) => c.san === san)
      if (!kind) k.kinder.push((kind = { san, kinder: [] }))
      k = kind
    }
  }
  return wurzel
}

/** Baum als eingerückte Namen, gut lesbar im Vergleich */
function umriss(k: Namensknoten, tiefe = 0): string[] {
  return k.kinder.flatMap((c) => [`${'  '.repeat(tiefe)}${c.kurz} (${c.linien})`, ...umriss(c, tiefe + 1)])
}

describe('Eröffnungsbaum nach Lichess-Namen', () => {
  const baum = baueNamensbaum(
    zugbaum('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', 'e4 e5 Nf3 Nc6 Bb5 a6'),
    namen,
  )

  it('beginnt bei jedem neuen Namen ein Blatt und zeigt nur gespielte Linien', () => {
    expect(umriss(baum)).toEqual([
      "King's Pawn Game (3)",
      '  Sicilian Defense (2)',
      '    Modern Variations (2)',
      '      Main Line (2)',
      '        Najdorf Variation (1)',
      '          English Attack (1)',
      '        Dragon Variation (1)',
      "  King's Knight Opening (1)",
      '    Normal Variation (1)',
      '      Ruy Lopez (1)',
      '        Morphy Defense (1)',
    ])
  })

  it('legt nach einem Rücksprung auf „Sicilian Defense“ kein zweites Blatt an', () => {
    const sizilianisch = baum.kinder[0].kinder[0]
    expect(sizilianisch.kinder.map((k) => k.kurz)).toEqual(['Modern Variations'])
  })

  it('merkt sich den Zug, mit dem ein Name beginnt', () => {
    const najdorf = baum.kinder[0].kinder[0].kinder[0].kinder[0].kinder[0]
    expect(najdorf.name).toBe('Sicilian Defense: Najdorf Variation')
    expect(najdorf.pfad.join(' ')).toBe('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6')
  })

  it('findet den Namen der Linie auf dem Brett', () => {
    expect(aktuellerName(baum, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4'.split(' '))?.name).toBe('Ruy Lopez: Morphy Defense')
    expect(aktuellerName(baum, [])).toBeNull()
  })

  it('kürzt Namen derselben Eröffnung', () => {
    expect(kurzName('Sicilian Defense: Najdorf Variation', 'Sicilian Defense: Modern Variations, Main Line')).toBe('Najdorf Variation')
    expect(kurzName('Sicilian Defense: Najdorf Variation, English Attack', 'Sicilian Defense: Najdorf Variation')).toBe('English Attack')
    expect(kurzName('Ruy Lopez', "King's Knight Opening: Normal Variation")).toBe('Ruy Lopez')
  })
})

describe('stellungenVorrechnen', () => {
  // Alle Folgen aus drei Halbzügen: genug Stellungen für mehrere Stücke
  const breit = () => {
    const zug = (san: string, kinder: Zugknoten[] = []): Zugknoten => ({ san, kinder })
    const weiss = ['a3', 'b3', 'c3', 'd3', 'e3', 'f3', 'g3', 'h3', 'a4', 'b4', 'c4', 'd4']
    const schwarz = ['a6', 'b6', 'c6', 'd6', 'e6', 'f6', 'g6', 'h6', 'a5', 'b5', 'c5', 'd5']
    return zug('', weiss.map((w) => zug(w, schwarz.map((s) => zug(s, ['Nf3', 'Nc3', 'Nh3', 'Na3'].map((n) => zug(n)))))))
  }
  it('lässt zwischendurch anderes zu und rechnet beim zweiten Mal nichts mehr', async () => {
    let pausen = 0
    const uhr = setInterval(() => pausen++)
    expect(await stellungenVorrechnen(breit(), () => true)).toBe(true)
    clearInterval(uhr)
    expect(pausen).toBeGreaterThan(0)
    const start = performance.now()
    baueNamensbaum(breit(), namen)
    expect(performance.now() - start).toBeLessThan(50)
  })
  it('hört auf, sobald der Baum nicht mehr gebraucht wird', async () => {
    expect(await stellungenVorrechnen(zugbaum('e4 e5 Nf3'), () => false)).toBe(false)
  })
})

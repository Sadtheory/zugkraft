// Tests: PGN-Export mit einem Kapitel pro Eröffnung
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import namen from '../src/daten/eroeffnungen.json'
import { lesePgn, type PgnKnoten } from '../src/repertoire/pgn'
import { kapitelMeldung, pgnDateiname, repertoireAlsPgn, type ExportKnoten } from '../src/repertoire/pgnExport'

/** Baut einen Exportbaum aus Linien, mit Kommentaren zu einzelnen Zügen */
function baum(linien: string[], kommentare: Record<string, string> = {}): ExportKnoten {
  const wurzel: ExportKnoten = { san: '', kinder: [] }
  for (const linie of linien) {
    let k = wurzel
    for (const san of linie.split(' ')) {
      let kind = k.kinder.find((c) => c.san === san)
      if (!kind) k.kinder.push((kind = { san, kommentar: kommentare[san], kinder: [] }))
      k = kind
    }
  }
  return wurzel
}

/** Alle Linien eines gelesenen PGN-Baums, zum Vergleich mit dem Original */
function linienVon(k: PgnKnoten): string[] {
  if (!k.kinder.length) return [k.pfad.join(' ')]
  return k.kinder.flatMap(linienVon)
}

const NAJDORF = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3'
const NAJDORF_E6 = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e6'
const DRACHE = 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3'
const SPANISCH = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4'

describe('PGN-Export', () => {
  const text = repertoireAlsPgn(baum([NAJDORF, NAJDORF_E6, DRACHE, SPANISCH], { Be3: 'spielte hier Be3' }), namen, {
    titel: 'Repertoire von Testerin',
    farbe: 'white',
  })
  const kapitel = lesePgn(text)
  /** Text ohne Zeilenumbrüche, damit der Umbruch die Suche nicht stört */
  const flach = text.replace(/\s+/g, ' ')

  it('macht ein Kapitel pro Eröffnungsname, in der Reihenfolge des Baums', () => {
    expect(kapitel.map((k) => k.kopf.ChapterName)).toEqual([
      'Sicilian Defense: Najdorf Variation, English Attack',
      'Sicilian Defense: Dragon Variation',
      'Ruy Lopez: Morphy Defense',
    ])
    expect(kapitel[0].kopf.Event).toBe('Repertoire von Testerin: Sicilian Defense: Najdorf Variation, English Attack')
    expect(kapitel[0].kopf.Orientation).toBe('white')
  })

  it('verliert beim Wiedereinlesen keine Linie und schreibt Abzweigungen als Varianten', () => {
    expect(kapitel.flatMap((k) => linienVon(k.wurzel)).sort()).toEqual([NAJDORF, NAJDORF_E6, DRACHE, SPANISCH].sort())
    expect(flach).toContain('6... e5 (6... e6) 7. Nb3')
    kapitel.forEach((k) => expect(k.fehler).toEqual([]))
  })

  it('übernimmt Kommentare und setzt danach die Zugnummer', () => {
    expect(flach).toContain('6. Be3 { spielte hier Be3 } 6... e5')
  })

  it('schreibt Zeilen mit höchstens 80 Zeichen', () => {
    expect(Math.max(...text.split('\n').map((z) => z.length))).toBeLessThanOrEqual(90)
    expect(text.split('\n').filter((z) => !z.startsWith('[')).every((z) => z.length <= 80)).toBe(true)
  })

  it('wählt einen sauberen Dateinamen und warnt ab 65 Kapiteln', () => {
    expect(pgnDateiname('Repertoire von Dr. Nykterstein', 'black')).toBe('zugkraft-repertoire-von-dr-nykterstein-schwarz.pgn')
    expect(pgnDateiname('Weiß', 'white')).toBe('zugkraft-weiss.pgn')
    expect(pgnDateiname('Größte Überraschung', 'black')).toBe('zugkraft-groesste-ueberraschung-schwarz.pgn')
    expect(kapitelMeldung(3)).toContain('3 Kapiteln')
    expect(kapitelMeldung(65)).toContain('höchstens 64')
  })
})

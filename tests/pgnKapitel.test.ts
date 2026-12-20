// Tests: Kodierung von PGN-Dateien, Kapitelnamen und Lichess-Namen der Karten
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { gesetzt, hauptlinie, kapitelNamen, kartenAusPartie, lesePgn, lichessNameDerHauptlinie } from '../src/repertoire/pgn'
import { kapitelAnfaenge } from '../src/repertoire/kapitel'
import { bytesAlsText } from '../src/speicher/textLesen'
import namen from '../src/daten/eroeffnungen.json'

describe('Kodierung', () => {
  it('liest UTF-8 unverändert und lässt ein BOM weg', () => {
    const utf8 = new TextEncoder().encode('\uFEFF[Event "Grünfeld-Indisch, Läufer, Größe"]')
    expect(bytesAlsText(utf8)).toBe('[Event "Grünfeld-Indisch, Läufer, Größe"]')
  })

  it('liest eine Datei in Windows-Kodierung mit richtigen Umlauten', () => {
    // "Grünfeld Öffnung ß" in Windows-1252: ü = FC, Ö = D6, ß = DF
    const bytes = new Uint8Array([0x47, 0x72, 0xfc, 0x6e, 0x66, 0x65, 0x6c, 0x64, 0x20, 0xd6, 0x66, 0x66, 0x6e, 0x75, 0x6e, 0x67, 0x20, 0xdf])
    expect(bytesAlsText(bytes)).toBe('Grünfeld Öffnung ß')
  })
})

describe('Kapitel einer PGN', () => {
  it('nimmt ChapterName und Event-Namen als Kapitel', () => {
    const partien = lesePgn(`[Event "Grünfeld: Abtausch"]

1. d4 Nf6 *

[Event "Grünfeld: Russisch"]

1. d4 Nf6 *`)
    expect(kapitelNamen(partien)).toEqual([
      { name: 'Abtausch', benannt: true },
      { name: 'Russisch', benannt: true },
    ])
  })

  it('übergeht ein Event, das alle Partien teilen, und nimmt den Titel unter White', () => {
    const partien = lesePgn(`[Event "Mein Repertoire"]
[White "Abtausch 7.Bc4"]
[Black "?"]

1. d4 Nf6 *

[Event "Mein Repertoire"]
[White "Russisch 5.Qb3"]
[Black "?"]

1. d4 Nf6 *`)
    expect(kapitelNamen(partien).map((k) => k.name)).toEqual(['Abtausch 7.Bc4', 'Russisch 5.Qb3'])
  })

  it('setzt Titel unter White und Black zu "Weiß: Schwarz" zusammen', () => {
    const partien = lesePgn(`[Event "Grünfeld-Indisch"]
[White "Abtauschvariante"]
[Black "7.Lc4 & 12.Dd2 Teil 1"]

1. d4 Nf6 *

[Event "Grünfeld-Indisch"]
[White "Russisches System"]
[Black "7.e4 a6"]

1. d4 Nf6 *`)
    expect(kapitelNamen(partien).map((k) => k.name)).toEqual(['Abtauschvariante: 7.Lc4 & 12.Dd2 Teil 1', 'Russisches System: 7.e4 a6'])
  })

  it('hält Platzhalter wie N/A, ? und NN nicht für Namen', () => {
    for (const w of ['N/A', 'n/a', '?', '??', 'NN', 'N.N.', '-', '', '  ']) expect(gesetzt(w)).toBe(false)
    for (const w of ['Abtauschvariante', 'Nadja', 'NA-Linie']) expect(gesetzt(w)).toBe(true)
    const partien = lesePgn(`[Event "Grünfeld-Indisch"]
[White "N/A"]
[Black "N/A"]

1. d4 Nf6 *

[Event "Grünfeld-Indisch"]
[White "N/A"]
[Black "N/A"]

1. e4 c5 *`)
    expect(kapitelNamen(partien).map((k) => k.benannt)).toEqual([false, false])
  })

  it('nimmt den Lichess-Namen am Ende der Hauptlinie', () => {
    const [p] = lesePgn('1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. Nf3 Bg7 5. Qb3 (5. Bf4) 5... dxc4 *')
    expect(lichessNameDerHauptlinie(p, namen)).toBe('Grünfeld Defense: Russian Variation')
  })

  it('erkennt Partien ohne Namen als nicht benannt', () => {
    const partien = lesePgn(`[Event "?"]

1. d4 *

[Event "?"]

1. e4 *`)
    expect(kapitelNamen(partien)).toEqual([
      { name: 'Partie 1', benannt: false },
      { name: 'Partie 2', benannt: false },
    ])
  })
})

describe('Lichess-Namen der Karten', () => {
  const [partie] = lesePgn(`[Event "Grünfeld"]

1. d4 Nf6 2. c4 g6 3. Nc3 d5 4. cxd5 Nxd5 5. e4 Nxc3 6. bxc3 Bg7 (6... c5) *`)

  it('gibt jeder Karte den Namen der Stellung nach ihrem Zug, Unbenanntes erbt', () => {
    const { karten } = kartenAusPartie(partie, 'black', 'Grünfeld', namen)
    const name = (san: string) => karten.find((k) => k.san === san)?.eroeffnung
    expect(name('d5')).toBe('Grünfeld Defense')
    expect(name('Nxd5')).toMatch(/^Grünfeld Defense: Exchange Variation/)
    expect(name('Bg7')).toMatch(/^Grünfeld Defense: Exchange Variation/)
  })

  it('nimmt ohne Namensliste den Ersatznamen', () => {
    const { karten } = kartenAusPartie(partie, 'black', 'Grünfeld')
    expect(new Set(karten.map((k) => k.eroeffnung))).toEqual(new Set(['Grünfeld']))
  })
})

describe('Kapitelanfänge', () => {
  const z = (t: string) => t.split(' ')
  it('lässt jedes Kapitel dort beginnen, wo es sich von den anderen trennt', () => {
    const abtausch = z('d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3')
    const russisch = z('d4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Qb3')
    const londoner = z('d4 Nf6 Bf4 g6')
    expect(kapitelAnfaenge([abtausch, russisch, londoner])).toEqual([
      z('d4 Nf6 c4 g6 Nc3 d5 cxd5'),
      z('d4 Nf6 c4 g6 Nc3 d5 Nf3'),
      z('d4 Nf6 Bf4'),
    ])
  })

  it('setzt ein enthaltenes Kapitel an sein Ende und verwirft doppelte', () => {
    const kurz = z('d4 Nf6 c4')
    const lang = z('d4 Nf6 c4 g6 Nc3')
    expect(kapitelAnfaenge([kurz, lang])).toEqual([kurz, z('d4 Nf6 c4 g6')])
    // Zwei gleiche Hauptlinien: nur die erste bekommt ein Kapitel
    expect(kapitelAnfaenge([lang, lang])).toEqual([lang, null])
  })

  it('liest die Hauptlinie einer Partie', () => {
    const [p] = lesePgn('1. d4 Nf6 (1... d5 2. c4) 2. c4 g6 *')
    expect(hauptlinie(p)).toEqual(z('d4 Nf6 c4 g6'))
  })
})

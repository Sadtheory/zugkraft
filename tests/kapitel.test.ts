// Tests: Kapitel, Bibliotheksbaum und Sicherung der Bibliothek
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { gemeinsamerAnfang, kapitelSortiert, kapitelVon, kapitelVorschlaege } from '../src/repertoire/kapitel'
import { kartenAusLinie } from '../src/repertoire/karten'
import { bibliotheksOrdner, type Ordner } from '../src/lernen/ordner'
import { einlesen } from '../src/lernen/austausch'
import type { Namensknoten } from '../src/lernen/namensbaum'
import type { Kapitel, Repertoire } from '../src/repertoire/typen'

const kap = (id: string, linie: string): Kapitel => ({ id, name: id, linie: linie.split(' ') })
const knoten = (name: string, pfad: string, kinder: Namensknoten[] = []): Namensknoten => ({
  name,
  kurz: name,
  pfad: pfad ? pfad.split(' ') : [],
  linien: 1,
  kinder,
})

describe('Kapitel', () => {
  const sizi = kap('Sizilianisch', 'e4 c5')
  const najdorf = kap('Najdorf', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6')

  it('ordnet eine Karte dem tiefsten passenden Kapitel zu', () => {
    const [e4, nf3] = kartenAusLinie(['e4', 'c5', 'Nf3'], 'white')
    expect(kapitelVon(nf3, [sizi, najdorf])?.id).toBe('Sizilianisch')
    // 1. e4 liegt vor jedem Kapitelbeginn
    expect(kapitelVon(e4, [sizi])).toBeNull()
    const tief = kartenAusLinie('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3'.split(' '), 'white').at(-1)!
    expect(kapitelVon(tief, [sizi, najdorf])?.id).toBe('Najdorf')
  })

  it('sortiert Unterkapitel hinter ihr Kapitel', () => {
    const franz = kap('Französisch', 'e4 e6')
    expect(kapitelSortiert([najdorf, franz, sizi]).map((k) => k.id)).toEqual(['Sizilianisch', 'Najdorf', 'Französisch'])
  })

  it('schlägt die erste Ebene mit mehreren Lichess-Namen vor, ohne vorhandene', () => {
    const wurzel = knoten('', '', [
      knoten("King's Pawn Game", 'e4', [knoten('Sicilian Defense', 'e4 c5'), knoten('French Defense', 'e4 e6')]),
    ])
    expect(kapitelVorschlaege(wurzel, [])).toEqual([
      { name: 'Sicilian Defense', linie: ['e4', 'c5'] },
      { name: 'French Defense', linie: ['e4', 'e6'] },
    ])
    expect(kapitelVorschlaege(wurzel, [sizi]).map((v) => v.name)).toEqual(['French Defense'])
    // Nur ein Name in allen Ebenen: kein Vorschlag
    expect(kapitelVorschlaege(knoten('', '', [knoten('London System', 'd4')]), [])).toEqual([])
  })

  it('findet den gemeinsamen Anfang der Linien eines Studienkapitels', () => {
    const karten = [...kartenAusLinie(['e4', 'c5', 'Nf3', 'd6'], 'white'), ...kartenAusLinie(['e4', 'c5', 'c3'], 'white')]
    // Die Karte für 1. e4 selbst gehört dazu, deshalb bleibt nur e4
    expect(gemeinsamerAnfang(karten)).toEqual(['e4'])
    expect(gemeinsamerAnfang(karten.filter((k) => k.linie.length > 0))).toEqual(['e4', 'c5'])
  })
})

describe('Bibliotheksbaum fürs Training', () => {
  const e4 = kartenAusLinie(['e4', 'c5', 'Nf3', 'd6', 'd4'], 'white', 'Sicilian Defense')
  const london = kartenAusLinie(['d4', 'd5', 'Bf4'], 'white', 'London System')
  const rep = (id: string, name: string, karten: typeof e4, mappeId: string | null, kapitel: Kapitel[] = []): Repertoire => ({
    id,
    name,
    farbe: 'white',
    mappeId,
    kartenIds: karten.map((k) => k.id),
    kapitel,
  })
  const namen = (o: Ordner[], tiefe = 0): string[] =>
    o.flatMap((x) => [`${'  '.repeat(tiefe)}${x.name} (${x.karten.length})`, ...(x.ebene === 'mappe' || x.ebene === 'repertoire' ? namen(x.unterordner, tiefe + 1) : [])])

  it('zeigt Ordner, Repertoires und Kapitel mit „Ohne Kapitel“ für den Rest', () => {
    const baum = bibliotheksOrdner(
      [{ id: 'm1', name: 'Weiß 1. e4' }],
      [rep('r1', 'e4-Repertoire', e4, 'm1', [kap('Sizilianisch', 'e4 c5')]), rep('r2', 'London', london, null)],
      [...e4, ...london],
    )
    expect(namen(baum)).toEqual([
      'Weiß 1. e4 (3)',
      '  e4-Repertoire (3)',
      '    Sizilianisch (2)',
      '    Ohne Kapitel (1)',
      'London (2)',
      '  London System (2)',
    ])
    // Jede Gruppe kennt ihr Repertoire, damit man sie dort löschen kann
    const [mappe, london2] = baum
    expect(mappe.mappeId).toBe('m1')
    const [, ohne] = mappe.unterordner[0].unterordner
    expect([ohne.repertoireId, ohne.kapitelId]).toEqual(['r1', ''])
    expect(mappe.unterordner[0].unterordner[0].kapitelId).toBe('Sizilianisch')
    expect(london2.unterordner[0].repertoireId).toBe('r2')
    expect(london2.unterordner[0].unterordner.every((v) => v.repertoireId === 'r2')).toBe(true)
  })

  it('zählt eine gemeinsame Karte in jedem Repertoire, im Ordner aber nur einmal', () => {
    const baum = bibliotheksOrdner([{ id: 'm', name: 'Ordner' }], [rep('a', 'A', e4, 'm'), rep('b', 'B', e4.slice(0, 1), 'm')], e4)
    expect(namen(baum).filter((z) => !z.startsWith('    '))).toEqual(['Ordner (3)', '  A (3)', '  B (1)'])
  })
})

describe('Sicherung mit Bibliothek', () => {
  it('liest Ordner, Repertoires und Kapitel und verwirft kaputte Einträge', async () => {
    const karte = kartenAusLinie(['e4'], 'white')[0]
    const datei = new File(
      [
        JSON.stringify({
          format: 'zugkraft-lernkarten',
          version: 2,
          exportiert: new Date().toISOString(),
          karten: [karte],
          bibliothek: {
            mappen: [{ id: 'm1', name: 'Weiß' }, { name: 'ohne ID' }],
            repertoires: [
              { id: 'r1', name: 'e4', farbe: 'white', mappeId: 'm1', kartenIds: [karte.id], kapitel: [{ id: 'k', name: 'Sizi', linie: ['e4', 'c5'] }, { id: 'kaputt' }] },
              { id: 'r2', name: 'falsche Farbe', farbe: 'rot', kartenIds: [] },
              { id: 'r3', name: 'fremder Ordner', farbe: 'black', mappeId: 'gibt-es-nicht' },
            ],
          },
        }),
      ],
      'sicherung.json',
    )
    const { karten, bibliothek } = await einlesen(datei)
    expect(karten).toHaveLength(1)
    expect(bibliothek?.mappen).toEqual([{ id: 'm1', name: 'Weiß' }])
    expect(bibliothek?.repertoires.map((r) => [r.id, r.mappeId, r.kapitel.length, r.kartenIds.length])).toEqual([
      ['r1', 'm1', 1, 1],
      ['r3', null, 0, 0],
    ])
  })
})

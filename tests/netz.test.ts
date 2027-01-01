// Tests: Anordnung des Liniennetzes
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { describe, expect, it } from 'vitest'
import { baueBaum, type Knoten } from '../src/repertoire/baum'
import { kartenAusLinie } from '../src/repertoire/karten'
import { familieVon, familienIm, nurFamilie } from '../src/repertoire/familie'
import { abzweigeZu, baueNetz, ZEILEN_VON_SELBST, type Netz } from '../src/repertoire/netz'

const baum = (...linien: string[]) => baueBaum(linien.flatMap((l) => kartenAusLinie(l.split(' '), 'white')), 'white')
const halt = (n: Netz, s: string) => n.halte.find((h) => h.schluessel === s)
const zeilen = (n: Netz) => new Set(n.halte.map((h) => h.y)).size

/** Künstlicher Baum: jeder Knoten hat `breit` Kinder, `tief` Ebenen lang */
function kuenstlich(breit: number, tief: number, pfad: string[] = []): Knoten {
  const kinder = tief ? Array.from({ length: breit }, (_, i) => kuenstlich(breit, tief - 1, [...pfad, `z${i}`])) : []
  return { san: pfad.at(-1) ?? '', pfad, eigener: pfad.length % 2 === 1, kinder, karten: 1 }
}

describe('Liniennetz', () => {
  it('zeigt mit abzweigeZu jeden gesuchten Zug, auch tief in einem großen Baum', () => {
    const w = kuenstlich(3, 6)
    const ziel = 'z2 z1 z2 z2 z1 z2'
    expect(halt(baueNetz(w, ''), ziel)).toBeUndefined()
    expect(halt(baueNetz(w, '', new Set(abzweigeZu(w, [ziel]))), ziel)).toBeDefined()
  })

  it('führt die Hauptlinie geradeaus und Abzweige nach unten', () => {
    const n = baueNetz(baum('e4 e5 Nf3 Nc6 Bb5', 'e4 e5 Nf3 d6 d4', 'e4 c5 Nf3'), '')
    expect(halt(n, 'e4 e5')!.y).toBe(halt(n, 'e4')!.y)
    expect(halt(n, 'e4 c5')!.y).toBeGreaterThan(halt(n, 'e4 e5 Nf3 d6')!.y)
    expect(halt(n, 'e4 c5')!.x).toBe(halt(n, 'e4 e5')!.x)
    expect(halt(n, 'e4 c5')!.farbe).not.toBe(halt(n, 'e4 e5')!.farbe)
    expect(n.enden).toHaveLength(3)
  })

  it('legt nie zwei Halte auf denselben Platz und lässt keine Strecke fehlen', () => {
    const n = baueNetz(kuenstlich(3, 5), 'z2 z1 z2 z0 z1')
    expect(new Set(n.halte.map((h) => `${h.x}|${h.y}`)).size).toBe(n.halte.length)
    expect(n.strecken).toHaveLength(n.halte.length - 1)
  })

  it('klappt tiefe Zweige ein und öffnet sie auf Wunsch', () => {
    const wurzel = kuenstlich(3, 6)
    const zu = baueNetz(wurzel, '')
    expect(zeilen(zu)).toBeLessThanOrEqual(ZEILEN_VON_SELBST)
    const versteckt = zu.halte.find((h) => h.versteckt)!
    expect(versteckt.versteckt).toBe(2)
    expect(zeilen(baueNetz(wurzel, '', new Set([versteckt.schluessel])))).toBe(zeilen(zu) + 2)
  })

  it('zeigt die Stellung am Brett immer und klappt dafür keine anderen Zweige zu', () => {
    const wurzel = kuenstlich(3, 6)
    const aktiv = 'z2 z2 z2 z2 z2 z2'
    const vorher = baueNetz(wurzel, '')
    const nachher = baueNetz(wurzel, aktiv)
    expect(halt(vorher, aktiv)).toBeUndefined()
    expect(halt(nachher, aktiv)).toBeDefined()
    expect(vorher.halte.every((h) => halt(nachher, h.schluessel))).toBe(true)
  })

  it('faltet lange Strecken ohne Abzweig, aber nicht über der Stellung am Brett', () => {
    const linie = 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O'
    const gefaltet = baueNetz(baum(linie), '')
    expect(gefaltet.falten).toHaveLength(1)
    expect(gefaltet.falten[0].knoten).toHaveLength(7)
    expect(halt(gefaltet, 'e4')).toBeDefined()
    expect(halt(gefaltet, linie)).toBeDefined()
    expect(baueNetz(baum(linie), '', new Set([gefaltet.falten[0].schluessel])).falten).toHaveLength(0)
    expect(halt(baueNetz(baum(linie), 'e4 e5 Nf3 Nc6'), 'e4 e5 Nf3 Nc6')).toBeDefined()
  })

  it('gibt jeder Eröffnung ihre feste Farbe', () => {
    expect(familieVon(['e4', 'e5', 'Nf3'])).toBe(0)
    expect(familieVon(['e4', 'c5'])).toBe(1)
    expect(familieVon(['e4'])).toBeNull()
    expect(familieVon(['c4', 'e5'])).toBe(7)
    const wurzel = baum('e4 e5 Nf3 Nc6 Bb5', 'e4 e5 Nf3 d6 d4', 'e4 c5 Nf3')
    expect(familienIm(wurzel)).toEqual([{ familie: 0, linien: 2 }, { familie: 1, linien: 1 }])
    const nur = baueNetz(nurFamilie(wurzel, 1), '')
    expect(halt(nur, 'e4 c5')!.farbe).toBe(1)
    expect(halt(nur, 'e4 e5')).toBeUndefined()
  })

  it('kommt mit einem leeren Repertoire zurecht', () => {
    expect(baueNetz(baum(), '').halte).toHaveLength(1)
  })
})

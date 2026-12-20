// Tests: Tagesplan mit Limit für neue Karten und Vorstellen neuer Karten in der Sitzung
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { describe, expect, it } from 'vitest'
import { heuteDran, tagesplan, tagVon } from '../src/srs/tagesplan'
import { bewerte, istNeu } from '../src/srs/scheduler'
import { Sitzung } from '../src/training/sitzung'
import { kartenAusLinie } from '../src/repertoire/karten'
import type { Lernkarte } from '../src/repertoire/typen'

const weg = (k: Lernkarte) => [...k.linie, k.san].join(' ')
const morgen = new Date(Date.now() + 86_400_000)
const jetzt = () => new Date(Date.now() + 1000)

/** Eine schon geübte Karte, die jetzt wieder fällig ist */
function wiederholung(karte: Lernkarte): Lernkarte {
  const geuebt = bewerte(karte, true, false, new Date(Date.now() - 10 * 86_400_000))
  return { ...geuebt, fsrs: { ...geuebt.fsrs, due: new Date(Date.now() - 60_000) } }
}

describe('Tagesplan', () => {
  it('nimmt alle fälligen Wiederholungen und neue Karten nur bis zum Limit', () => {
    const neue = kartenAusLinie(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'], 'white')
    const alt = kartenAusLinie(['d4', 'd5', 'c4'], 'white').map(wiederholung)
    const plan = tagesplan([...neue, ...alt], jetzt(), 2)
    expect(plan.wiederholungen).toHaveLength(2)
    expect(plan.neue.map(weg)).toEqual(['e4', 'e4 e5 Nf3'])
    expect(plan.wartend).toBe(2)
    expect(heuteDran(plan)).toHaveLength(4)
  })

  it('ohne Limit kommen alle neuen Karten dran', () => {
    const neue = kartenAusLinie(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'white')
    const plan = tagesplan(neue, jetzt(), Infinity)
    expect(plan.neue).toHaveLength(3)
    expect(plan.wartend).toBe(0)
  })

  it('ist das Limit erreicht, kommen nur noch Wiederholungen', () => {
    const neue = kartenAusLinie(['e4', 'e5', 'Nf3'], 'white')
    const alt = kartenAusLinie(['d4'], 'white').map(wiederholung)
    const plan = tagesplan([...neue, ...alt], jetzt(), 0)
    expect(plan.neue).toEqual([])
    expect(plan.wiederholungen.map(weg)).toEqual(['d4'])
    expect(plan.wartend).toBe(2)
  })

  it('lässt nicht fällige Karten weg', () => {
    const spaeter = kartenAusLinie(['d4'], 'white').map((k) => ({ ...wiederholung(k), fsrs: { ...wiederholung(k).fsrs, due: morgen } }))
    expect(heuteDran(tagesplan(spaeter, jetzt(), 20))).toEqual([])
  })

  it('schreibt den Tag in Ortszeit', () => {
    expect(tagVon(new Date(2026, 11, 20, 23, 30))).toBe('2026-12-20')
    expect(tagVon(new Date(2027, 0, 3, 0, 5))).toBe('2027-01-03')
  })
})

describe('Neue Karten in der Sitzung', () => {
  it('zeigt neue Karten erst und fragt sie am Ende der Runde ab', () => {
    const karten = kartenAusLinie(['e4', 'e5', 'Nf3'], 'white')
    const sitzung = new Sitzung(karten, jetzt())
    expect(sitzung.zeigen).toBe(true)
    expect(sitzung.nochZuZeigen).toBe(2)

    sitzung.vorstellen()
    expect(sitzung.aktuelle?.san).toBe('Nf3')
    expect(sitzung.zeigen).toBe(true)
    sitzung.vorstellen()

    // Beide gezeigt: Jetzt kommt die echte Abfrage, wieder von vorn
    expect(sitzung.gezeigt).toBe(2)
    expect(sitzung.nochZuZeigen).toBe(0)
    expect(sitzung.zeigen).toBe(false)
    expect(sitzung.aktuelle?.san).toBe('e4')
    const bewertet = sitzung.antworte('e4')
    expect(bewertet && istNeu(bewertet)).toBe(false)
    expect(sitzung.verlauf).toHaveLength(1)
  })

  it('fragt schon geübte Karten sofort ab', () => {
    const karten = kartenAusLinie(['d4'], 'white').map(wiederholung)
    const sitzung = new Sitzung(karten, jetzt())
    expect(sitzung.zeigen).toBe(false)
    expect(sitzung.nochZuZeigen).toBe(0)
  })

  it('eine nach dem Zeigen falsch beantwortete Karte wird nicht noch einmal gezeigt', () => {
    const sitzung = new Sitzung(kartenAusLinie(['e4'], 'white'), jetzt())
    sitzung.vorstellen()
    sitzung.antworte('d4')
    // Die Karte kommt wieder, jetzt als Abfrage ohne Pfeil
    expect(sitzung.aktuelle?.san).toBe('e4')
    expect(sitzung.zeigen).toBe(false)
  })
})

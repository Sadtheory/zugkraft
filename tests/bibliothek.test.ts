// Tests: Sicherung in ein geändertes Repertoire einlesen, Änderungen aus einem anderen Tab
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)

import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/speicher/db', () => {
  const nichts = async () => {}
  const leer = async () => []
  return {
    alleKarten: leer, alleMappen: leer, alleRepertoires: leer,
    kartenSpeichern: vi.fn(nichts), karteLoeschen: nichts, kartenLoeschen: nichts,
    mappeSpeichern: nichts, mappeLoeschen: nichts,
    repertoireSpeichern: vi.fn(nichts), repertoireLoeschen: nichts,
  }
})

import { bibliothek } from '../src/lernen/bibliothek.svelte'
import { kartei } from '../src/lernen/kartei.svelte'
import { kartenAusLinie } from '../src/repertoire/karten'
import type { Lernkarte, Repertoire } from '../src/repertoire/typen'
import { kartenSpeichern, repertoireSpeichern } from '../src/speicher/db'

const zuege = (id: string) => bibliothek.kartenVon(bibliothek.repertoires.find((r) => r.id === id)!).map((k) => k.san)

async function einlesen(s: { karten: Lernkarte[]; repertoires: Repertoire[] }) {
  const ausgelassen = await bibliothek.zusammenfuehren([], s.repertoires, s.karten)
  const ergebnis = await kartei.importieren(s.karten, new Set(s.repertoires.flatMap((r) => r.kartenIds)), ausgelassen)
  await bibliothek.abgleichen(kartei.karten)
  return ergebnis
}

beforeEach(async () => {
  await kartei.laden()
  await bibliothek.laden()
  bibliothek.aktivId = null
})

describe('Sicherung einlesen', () => {
  it('bleibt beim heutigen Zug, wenn das Repertoire inzwischen anders spielt', async () => {
    const { id } = await bibliothek.anlegen('Mein', 'white')
    await bibliothek.linienAufnehmen(id, kartenAusLinie(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], 'white'))
    await bibliothek.linienAufnehmen(id, kartenAusLinie(['e4', 'c5', 'c3'], 'white'))
    const sicherung = { karten: kartei.karten, repertoires: bibliothek.repertoires }
    await bibliothek.herausnehmen(id, kartei.karten.filter((k) => k.san !== 'e4').map((k) => k.id))
    await bibliothek.linienAufnehmen(id, kartenAusLinie(['e4', 'e5', 'Bc4'], 'white'))

    const ergebnis = await einlesen(sicherung)
    // Nf3 und die Folgekarte Bb5 bleiben weg, die gelöschte Linie gegen c5 kommt zurück
    expect(zuege(id).sort()).toEqual(['Bc4', 'c3', 'e4'])
    expect(ergebnis).toMatchObject({ neu: 1, abweichend: 2 })
    expect(kartei.karten).toHaveLength(3)
    expect(bibliothek.repertoires).toHaveLength(1)
  })
  it('stellt ein gelöschtes Repertoire vollständig wieder her', async () => {
    const { id } = await bibliothek.anlegen('Mein', 'white')
    await bibliothek.linienAufnehmen(id, kartenAusLinie(['e4', 'e5', 'Nf3'], 'white'))
    const sicherung = { karten: kartei.karten, repertoires: bibliothek.repertoires }
    await bibliothek.loeschen(id)
    expect(await einlesen(sicherung)).toMatchObject({ neu: 2, abweichend: 0 })
    expect(zuege(id)).toEqual(['e4', 'Nf3'])
  })
})

describe('Anderer Tab', () => {
  it('übernimmt dessen Stand, ohne mitten in einer Änderung aufzuräumen', async () => {
    const { id } = await bibliothek.anlegen('Mein', 'white')
    const [karte] = kartenAusLinie(['e4'], 'white')
    vi.mocked(repertoireSpeichern).mockClear()
    // Das Repertoire nennt die Karte schon, sie selbst ist noch nicht gespeichert
    const rep = { ...bibliothek.repertoires[0], kartenIds: [karte.id] }
    bibliothek.ausTabUebernehmen({ mappen: bibliothek.mappen, repertoires: [rep], karten: [] })
    await bibliothek.abgleichen(kartei.karten)
    expect(repertoireSpeichern).not.toHaveBeenCalled()
    bibliothek.ausTabUebernehmen({ mappen: bibliothek.mappen, repertoires: [rep], karten: [karte] })
    expect(zuege(id)).toEqual(['e4'])
  })
  it('legt eine dort gelöschte Karte beim Bewerten nicht wieder an', async () => {
    const [karte] = kartenAusLinie(['e4'], 'white')
    vi.mocked(kartenSpeichern).mockClear()
    await kartei.aktualisieren(karte)
    expect(kartenSpeichern).not.toHaveBeenCalled()
    expect(kartei.karten).toEqual([])
  })
})

// Tests: Repertoire an Lichess-Studien senden, mit nachgestelltem Lichess
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { afterEach, describe, expect, it, vi } from 'vitest'
import { anLichessSenden, verteilen } from '../src/lichess/studieSenden'

/** Ein Kapitel im PGN-Format, wie der Export es liefert */
const kapitel = (n: number) => Array.from({ length: n }, (_, i) => `[ChapterName "K${i}"]\n\n1. e4 *\n`)

/** Stellt Lichess nach und merkt sich jede Anfrage */
function lichessNachstellen(vorhandeneKapitel = 0) {
  const anfragen: { methode: string; pfad: string; body: string }[] = []
  let neueStudien = 0
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const pfad = url.replace('https://lichess.org', '')
    const methode = init.method ?? 'GET'
    const body = init.body ? String(init.body) : ''
    anfragen.push({ methode, pfad, body })
    const json = (daten: unknown) => new Response(JSON.stringify(daten), { status: 200 })
    if (pfad === '/api/study' && methode === 'POST') return json({ id: `Neu0000${++neueStudien}` })
    if (pfad.includes('.pgn')) {
      const id = pfad.match(/study\/(\w{8})/)![1]
      const anzahl = id.startsWith('Neu') ? 1 : vorhandeneKapitel
      const text = Array.from({ length: anzahl }, (_, i) => `[ChapterURL "https://lichess.org/study/${id}/L${String(i).padStart(7, '0')}"]`).join('\n')
      return new Response(text, { status: 200 })
    }
    if (pfad.endsWith('/import-pgn')) {
      const n = (decodeURIComponent(body).match(/ChapterName/g) ?? []).length
      return json({ chapters: Array.from({ length: n }, (_, i) => ({ id: `Kap${i}`, name: `K${i}` })), error: null })
    }
    if (methode === 'DELETE') return new Response(null, { status: 204 })
    return new Response('', { status: 404 })
  })
  return anfragen
}

afterEach(() => vi.unstubAllGlobals())

describe('An Lichess-Studie senden', () => {
  it('teilt Kapitel in Gruppen, die in eine Studie passen', () => {
    expect(verteilen([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(verteilen([], 63)).toEqual([])
  })

  it('legt eine neue Studie an, fügt die Kapitel ein und löscht das leere Startkapitel', async () => {
    const anfragen = lichessNachstellen()
    const meldungen: string[] = []
    const ergebnis = await anLichessSenden('tok', kapitel(3), 'black', { art: 'neu', name: 'Test', sichtbarkeit: 'private' }, (t) => meldungen.push(t))

    expect(anfragen.map((a) => `${a.methode} ${a.pfad.split('?')[0]}`)).toEqual([
      'POST /api/study',
      'GET /api/study/Neu00001.pgn',
      'POST /api/study/Neu00001/import-pgn',
      'DELETE /api/study/Neu00001/L0000000',
    ])
    expect(anfragen[0].body).toContain('visibility=private')
    expect(anfragen[2].body).toContain('orientation=black')
    expect(ergebnis.studien).toEqual([{ id: 'Neu00001', name: 'Test', kapitel: 3 }])
    expect(meldungen).toContain('Füge 3 Kapitel ein …')
  })

  it('verteilt mehr als 63 Kapitel auf mehrere Studien mit „Teil“ im Namen', async () => {
    lichessNachstellen()
    const ergebnis = await anLichessSenden('tok', kapitel(70), 'white', { art: 'neu', name: 'Groß', sichtbarkeit: 'unlisted' })
    expect(ergebnis.studien.map((s) => [s.name, s.kapitel])).toEqual([
      ['Groß (Teil 1)', 63],
      ['Groß (Teil 2)', 7],
    ])
  })

  it('fügt in eine bestehende Studie ein, ohne etwas zu löschen', async () => {
    const anfragen = lichessNachstellen(10)
    const ergebnis = await anLichessSenden('tok', kapitel(5), 'white', { art: 'bestehend', id: 'Alt12345', name: 'Alt' })
    expect(anfragen.some((a) => a.methode === 'DELETE')).toBe(false)
    expect(ergebnis.studien).toEqual([{ id: 'Alt12345', name: 'Alt', kapitel: 5 }])
  })

  it('bricht ab, wenn die bestehende Studie zu voll ist', async () => {
    const anfragen = lichessNachstellen(62)
    await expect(anLichessSenden('tok', kapitel(5), 'white', { art: 'bestehend', id: 'Alt12345', name: 'Alt' })).rejects.toThrow(
      'nur noch Platz für 2 Kapitel',
    )
    expect(anfragen.some((a) => a.pfad.endsWith('/import-pgn'))).toBe(false)
  })
})

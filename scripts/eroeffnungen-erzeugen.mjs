// Erzeugt src/daten/eroeffnungen.json aus der freien Lichess-Eröffnungsliste
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Quelle: https://github.com/lichess-org/chess-openings (CC0, gemeinfrei).
// Aufruf: node scripts/eroeffnungen-erzeugen.mjs <Ordner mit a.tsv … e.tsv>
// Ergebnis: Stellung (die ersten vier FEN-Felder) → Name, wie Lichess ihn zeigt.

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Chess } from 'chess.js'

const ordner = process.argv[2]
if (!ordner) throw new Error('Ordner mit a.tsv bis e.tsv angeben')

const eintraege = []
for (const buchstabe of ['a', 'b', 'c', 'd', 'e']) {
  const zeilen = readFileSync(join(ordner, `${buchstabe}.tsv`), 'utf-8').trim().split('\n').slice(1)
  for (const zeile of zeilen) {
    const [, name, pgn] = zeile.split('\t')
    const zuege = pgn.replace(/\d+\.+/g, ' ').trim().split(/\s+/)
    eintraege.push({ name, zuege })
  }
}

// Bei Zugumstellungen gewinnt der Eintrag mit den wenigsten Zügen
eintraege.sort((a, b) => a.zuege.length - b.zuege.length)
const namen = {}
for (const { name, zuege } of eintraege) {
  const brett = new Chess()
  zuege.forEach((z) => brett.move(z))
  const stellung = brett.fen().split(' ').slice(0, 4).join(' ')
  namen[stellung] ??= name
}

writeFileSync('src/daten/eroeffnungen.json', JSON.stringify(namen))
console.log(`${Object.keys(namen).length} Stellungen mit Namen`)

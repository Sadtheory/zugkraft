// Fasst die Partieauswertung zu Stärken, Schwächen und Tipps zusammen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { kurzeFen, type Farbe } from '../repertoire/typen'
import { zugnummer, type PartieErgebnis } from './partieAnalyse'
import { farbeText, gebiet, t } from '../sprache/sprache.svelte'

/** Statistik für eine Eröffnungsfamilie mit einer Farbe */
export interface EroeffnungsStatistik {
  eroeffnung: string
  farbe: Farbe
  partien: number
  /** mittlere Theorietiefe in ganzen Zügen */
  mittlereTiefe: number
  /** tiefste Partie in ganzen Zügen */
  maxTiefe: number
  eigeneAbweichungen: number
  /** erzielte Punkte in Prozent */
  punkteProzent: number
}

/** Ein Fehler, also ein eigener Zug außerhalb der Theorie, der mehrfach vorkam */
export interface WiederkehrenderFehler {
  fen: string
  /** Züge von der Grundstellung bis zur Stellung, aus der ersten Partie mit diesem Fehler */
  linie: string[]
  farbe: Farbe
  eroeffnung: string
  halbzug: number
  gespielt: string
  theorie: string[]
  anzahl: number
  text: string
}

export interface Hinweis {
  statistik: EroeffnungsStatistik
  text: string
  fehler?: WiederkehrenderFehler
}

export interface Rueckmeldung {
  partien: number
  mittlereTiefe: number
  tiefste?: { zuege: number; variante: string }
  /** Punkte in Prozent, wenn ich nicht zuerst abgewichen bin, und wenn doch */
  punkteInTheorie?: number
  punkteNachEigenerAbweichung?: number
  staerken: Hinweis[]
  schwaechen: Hinweis[]
  fehler: WiederkehrenderFehler[]
  zusammenfassung: string
}


function mittel(werte: number[]): number {
  return werte.length ? werte.reduce((a, b) => a + b, 0) / werte.length : 0
}

function runde(wert: number, stellen = 1): number {
  const f = 10 ** stellen
  return Math.round(wert * f) / f
}

function prozent(punkte: number[]): number {
  return Math.round(100 * mittel(punkte))
}

/** "3 Züge" für "bleibst du 3 Züge in der Theorie" */
function zuegeText(zuege: number): string {
  return zuege === 1 ? t('1 Zug', '1 move') : `${runde(zuege).toLocaleString(gebiet())} ${t('Züge', 'moves')}`
}

/** "3 Zügen" für "nach 3 Zügen" */
function zuegenText(zuege: number): string {
  return zuege === 1 ? t('1 Zug', '1 move') : `${runde(zuege).toLocaleString(gebiet())} ${t('Zügen', 'moves')}`
}

/** "deinem 7. Zug" aus dem Index des Halbzugs */
function eigenerZugText(halbzug: number): string {
  const n = Math.floor(halbzug / 2) + 1
  return t(`deinem ${n}. Zug`, `your move ${n}`)
}

/** Gruppiert die Ergebnisse nach Eröffnungsfamilie und Farbe */
function statistiken(ergebnisse: PartieErgebnis[]): EroeffnungsStatistik[] {
  const gruppen = new Map<string, PartieErgebnis[]>()
  for (const e of ergebnisse) {
    const schluessel = `${e.farbe}|${e.eroeffnung}`
    gruppen.set(schluessel, [...(gruppen.get(schluessel) ?? []), e])
  }
  return [...gruppen.values()].map((liste) => ({
    eroeffnung: liste[0].eroeffnung,
    farbe: liste[0].farbe,
    partien: liste.length,
    mittlereTiefe: runde(mittel(liste.map((e) => e.theorieHalbzuege)) / 2),
    maxTiefe: Math.max(...liste.map((e) => e.theorieHalbzuege)) / 2,
    eigeneAbweichungen: liste.filter((e) => e.abweichung?.wer === 'ich').length,
    punkteProzent: prozent(liste.map((e) => e.punkte)),
  }))
}

/** Sammelt eigene Abweichungen und zählt, wie oft dieselbe Stellung falsch gespielt wurde */
function wiederkehrendeFehler(ergebnisse: PartieErgebnis[]): WiederkehrenderFehler[] {
  const fehler = new Map<string, WiederkehrenderFehler>()
  for (const e of ergebnisse) {
    const a = e.abweichung
    if (!a || a.wer !== 'ich') continue
    const schluessel = `${kurzeFen(a.fen)}|${a.gespielt}`
    const bekannt = fehler.get(schluessel)
    if (bekannt) {
      bekannt.anzahl++
      continue
    }
    fehler.set(schluessel, {
      fen: a.fen,
      linie: a.linie,
      farbe: e.farbe,
      eroeffnung: e.eroeffnung,
      halbzug: a.halbzug,
      gespielt: a.gespielt,
      theorie: a.theorie,
      anzahl: 1,
      text: '',
    })
  }
  return [...fehler.values()]
    .map((f) => ({
      ...f,
      text: t(
        `${f.eroeffnung} als ${farbeText(f.farbe)}: Bei ${eigenerZugText(f.halbzug)} hast du ` +
          `${f.anzahl === 1 ? 'einmal' : `${f.anzahl}-mal`} ${zugnummer(f.halbzug)} ${f.gespielt} gespielt. ` +
          `Die Theorie kennt hier vor allem ${f.theorie.join(', ') || 'keinen Hauptzug'}.`,
        `${f.eroeffnung} as ${farbeText(f.farbe)}: On ${eigenerZugText(f.halbzug)} you played ` +
          `${zugnummer(f.halbzug)} ${f.gespielt} ${f.anzahl === 1 ? 'once' : `${f.anzahl} times`}. ` +
          `Theory mainly knows ${f.theorie.join(', ') || 'no main move'} here.`,
      ),
    }))
    .sort((a, b) => b.anzahl - a.anzahl || a.halbzug - b.halbzug)
}

/** Erzeugt die komplette Rückmeldung aus den ausgewerteten Partien */
export function erstelleRueckmeldung(ergebnisse: PartieErgebnis[]): Rueckmeldung {
  const alle = statistiken(ergebnisse)
  const fehler = wiederkehrendeFehler(ergebnisse)
  const gesamtTiefe = runde(mittel(ergebnisse.map((e) => e.theorieHalbzuege)) / 2)

  const tiefstePartie = [...ergebnisse].sort((a, b) => b.theorieHalbzuege - a.theorieHalbzuege)[0]
  const inTheorie = ergebnisse.filter((e) => e.abweichung?.wer !== 'ich')
  const nachAbweichung = ergebnisse.filter((e) => e.abweichung?.wer === 'ich')

  // Stärken: Eröffnungen, in denen ich selten selbst abweiche und überdurchschnittlich tief bleibe
  const staerken: Hinweis[] = alle
    .filter((s) => s.partien >= 2 && s.eigeneAbweichungen / s.partien <= 0.25 && s.mittlereTiefe >= gesamtTiefe)
    .sort((a, b) => b.mittlereTiefe - a.mittlereTiefe || b.partien - a.partien)
    .slice(0, 3)
    .map((s) => ({
      statistik: s,
      text: t(
        `Als ${farbeText(s.farbe)} in der ${s.eroeffnung} bleibst du im Schnitt ${zuegeText(s.mittlereTiefe)} ` +
          `in der Theorie, in deiner besten Partie ${zuegeText(s.maxTiefe)}. ` +
          `Du holst hier ${s.punkteProzent} % der Punkte.`,
        `As ${farbeText(s.farbe)} in the ${s.eroeffnung} you stay in theory for ${zuegeText(s.mittlereTiefe)} on average, ` +
          `${zuegeText(s.maxTiefe)} in your best game. ` +
          `You score ${s.punkteProzent} % here.`,
      ),
    }))

  // Schwächen: Eröffnungen, in denen ich selbst die Theorie verlasse, frühe Abweichungen zuerst
  const schwaechen: Hinweis[] = alle
    .filter((s) => s.eigeneAbweichungen > 0)
    .sort((a, b) => b.eigeneAbweichungen - a.eigeneAbweichungen || a.mittlereTiefe - b.mittlereTiefe)
    .slice(0, 3)
    .map((s) => {
      const haeufigster = fehler.find((f) => f.eroeffnung === s.eroeffnung && f.farbe === s.farbe)
      const anteil = t(
        `${s.eigeneAbweichungen} von ${s.partien} Partie${s.partien === 1 ? '' : 'n'}`,
        `${s.eigeneAbweichungen} of ${s.partien} game${s.partien === 1 ? '' : 's'}`,
      )
      return {
        statistik: s,
        fehler: haeufigster,
        text: t(
          `Als ${farbeText(s.farbe)} in der ${s.eroeffnung} verlässt du in ${anteil} selbst die Theorie, ` +
            `im Schnitt nach ${zuegenText(s.mittlereTiefe)}. Hier musst du dich verbessern.` +
            (haeufigster
              ? ` Lerne vor allem die Stellung vor ${eigenerZugText(haeufigster.halbzug)}: ` +
                `Statt ${haeufigster.gespielt} spielt man ${haeufigster.theorie[0] ?? 'einen anderen Zug'}.`
              : ''),
          `As ${farbeText(s.farbe)} in the ${s.eroeffnung} you leave theory yourself in ${anteil}, ` +
            `after ${zuegenText(s.mittlereTiefe)} on average. This is where to improve.` +
            (haeufigster
              ? ` Above all, learn the position before ${eigenerZugText(haeufigster.halbzug)}: ` +
                `Instead of ${haeufigster.gespielt}, the move is ${haeufigster.theorie[0] ?? 'a different one'}.`
              : ''),
        ),
      }
    })

  let zusammenfassung =
    ergebnisse.length === 0
      ? t('Es gab keine auswertbaren Partien.', 'There were no games to analyze.')
      : t(
          `In ${ergebnisse.length} Partien warst du im Schnitt ${zuegeText(gesamtTiefe)} in der Theorie.`,
          `In ${ergebnisse.length} games you stayed in theory for ${zuegeText(gesamtTiefe)} on average.`,
        )
  if (inTheorie.length && nachAbweichung.length) {
    const drin = prozent(inTheorie.map((e) => e.punkte))
    const raus = prozent(nachAbweichung.map((e) => e.punkte))
    zusammenfassung += t(
      ` Wenn du in der Theorie bleibst, holst du ${drin} % der Punkte. Wenn du sie selbst zuerst verlässt, sind es ${raus} %.`,
      ` When you stay in theory you score ${drin} %. When you leave it first, it is ${raus} %.`,
    )
  }

  return {
    partien: ergebnisse.length,
    mittlereTiefe: gesamtTiefe,
    tiefste: tiefstePartie && { zuege: tiefstePartie.theorieHalbzuege / 2, variante: tiefstePartie.variante },
    punkteInTheorie: inTheorie.length ? prozent(inTheorie.map((e) => e.punkte)) : undefined,
    punkteNachEigenerAbweichung: nachAbweichung.length ? prozent(nachAbweichung.map((e) => e.punkte)) : undefined,
    staerken,
    schwaechen,
    fehler: fehler.slice(0, 5),
    zusammenfassung,
  }
}

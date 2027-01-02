// FSRS-Scheduler für die Lernkarten
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Grade } from 'ts-fsrs'
import { kartenId, type Lernkarte } from '../repertoire/typen'

// Leichte Streuung der Intervalle, damit nicht alle Karten am selben Tag fällig werden
const planer = fsrs(generatorParameters({ enable_fuzz: true }))

/** Angaben für eine neue Karte, ID und FSRS-Zustand ergänzt `neueKarte` */
export type KartenDaten = Omit<Lernkarte, 'id' | 'repertoireId' | 'fsrs'>

/** Legt eine neue, sofort fällige Lernkarte an. Pro Farbe gibt es ein Repertoire. */
export function neueKarte(daten: KartenDaten, jetzt = new Date()): Lernkarte {
  return {
    ...daten,
    id: kartenId(daten.farbe, daten.stellung, daten.san),
    repertoireId: daten.farbe,
    fsrs: createEmptyCard(jetzt),
  }
}

/**
 * Bewertet eine Antwort und berechnet den nächsten Fälligkeitstermin.
 * Ein falscher Zug zählt als "Again", ein richtiger nach Zögern oder Hinweis als "Hard",
 * ein richtiger Zug sonst als "Good".
 */
export function bewerte(karte: Lernkarte, richtig: boolean, gezoegert = false, jetzt = new Date()): Lernkarte {
  const note: Grade = !richtig ? Rating.Again : gezoegert ? Rating.Hard : Rating.Good
  const { card } = planer.next(karte.fsrs, jetzt, note)
  return { ...karte, fsrs: card }
}

/** Liefert alle Karten, die bis `jetzt` fällig sind, die überfälligsten zuerst */
export function faelligeKarten(karten: Lernkarte[], jetzt = new Date()): Lernkarte[] {
  return karten
    .filter((k) => new Date(k.fsrs.due) <= jetzt)
    .sort((a, b) => new Date(a.fsrs.due).getTime() - new Date(b.fsrs.due).getTime())
}

/** Ab so oft vergessen gilt eine Karte als schwierig */
export const SCHWER_AB_VERGESSEN = 3

/**
 * Hat man den Zug schon mehrmals vergessen? FSRS zählt in `lapses`, wie oft eine
 * gelernte Karte falsch beantwortet wurde. Fehler beim ersten Lernen zählen nicht.
 */
export function istSchwer(karte: Lernkarte): boolean {
  return karte.fsrs.lapses >= SCHWER_AB_VERGESSEN
}

/** Wurde die Karte noch nie geübt? */
export function istNeu(karte: Lernkarte): boolean {
  return karte.fsrs.state === State.New
}

/** Zeitpunkt der letzten Wiederholung, 0 für nie geübte Karten */
export function zuletztGeuebt(karte: Lernkarte): number {
  return karte.fsrs.last_review ? new Date(karte.fsrs.last_review).getTime() : 0
}

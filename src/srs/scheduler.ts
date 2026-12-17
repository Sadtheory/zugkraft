// FSRS-Scheduler für die Lernkarten
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { createEmptyCard, fsrs, generatorParameters, Rating, type Grade } from 'ts-fsrs'
import { kartenId, type Lernkarte, type RepertoireZug } from '../repertoire/typen'

// Leichte Streuung der Intervalle, damit nicht alle Karten am selben Tag fällig werden
const planer = fsrs(generatorParameters({ enable_fuzz: true }))

/** Legt für einen eigenen Repertoirezug eine neue, sofort fällige Lernkarte an */
export function neueKarte(repertoireId: string, zug: RepertoireZug, jetzt = new Date()): Lernkarte {
  return {
    id: kartenId(repertoireId, zug.stellung, zug.san),
    repertoireId,
    stellung: zug.stellung,
    san: zug.san,
    fsrs: createEmptyCard(jetzt),
  }
}

/**
 * Bewertet eine Antwort und berechnet den nächsten Fälligkeitstermin.
 * Ein falscher Zug zählt als "Again", ein richtiger nach Zögern als "Hard",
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

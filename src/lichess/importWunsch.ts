// Merkt sich über die Anmeldung bei Lichess hinweg, dass man gerade Studien importieren wollte
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)
//
// Die Anmeldung lädt die Seite neu. Der Vermerk liegt in sessionStorage, gilt also nur für
// diesen Tab, und wird beim ersten Lesen gelöscht. Wer abbricht und sich später anders
// anmeldet, soll nicht überrascht werden, darum läuft er nach zehn Minuten ab.

const SCHLUESSEL = 'zugkraft-import-nach-anmeldung'
const GUELTIG_MS = 10 * 60_000

export function importMerken(): void {
  try {
    sessionStorage.setItem(SCHLUESSEL, String(Date.now()))
  } catch {
    // ohne sessionStorage öffnet man den Import nach der Anmeldung selbst
  }
}

/** true, wenn der Import nach der Anmeldung wieder aufgehen soll. Der Vermerk ist danach weg. */
export function importNachAnmeldung(): boolean {
  try {
    const seit = Number(sessionStorage.getItem(SCHLUESSEL))
    sessionStorage.removeItem(SCHLUESSEL)
    return seit > 0 && Date.now() - seit < GUELTIG_MS
  } catch {
    return false
  }
}

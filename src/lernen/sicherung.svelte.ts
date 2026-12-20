// Schutz des Lernstands: dauerhafter Speicher und Erinnerung an eine Sicherung
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Alle Karten liegen nur im Browser. Wird der Platz knapp, darf der Browser sie löschen,
// Safari sogar nach einigen Wochen ohne Besuch. Zugkraft bittet deshalb um dauerhaften
// Speicher und erinnert ab einer gewissen Kartenzahl an eine Sicherungsdatei.

/** Ab so vielen Karten lohnt eine Sicherung */
export const SICHERN_AB_KARTEN = 20
/** So lange gilt eine Sicherung oder ein "Später" */
export const SICHERUNG_TAGE = 30

const LETZTE = 'zugkraft-letzte-sicherung'
const SPAETER = 'zugkraft-sicherung-spaeter'
const TAG_MS = 24 * 60 * 60 * 1000

function lesen(schluessel: string): number {
  try {
    return Number(localStorage.getItem(schluessel)) || 0
  } catch {
    return 0
  }
}

function schreiben(schluessel: string, wert: number): void {
  try {
    localStorage.setItem(schluessel, String(wert))
  } catch {
    // ohne localStorage erscheint die Erinnerung eben wieder
  }
}

/**
 * Soll die Erinnerung erscheinen? Nur mit genug Karten und wenn die letzte Sicherung
 * und das letzte "Später" länger als SICHERUNG_TAGE her sind.
 */
export function erinnerungNoetig(karten: number, letzte: number, spaeter: number, jetzt: number): boolean {
  if (karten < SICHERN_AB_KARTEN) return false
  const frist = SICHERUNG_TAGE * TAG_MS
  return jetzt - letzte > frist && jetzt - spaeter > frist
}

class Sicherung {
  letzte = $state(lesen(LETZTE))
  spaeter = $state(lesen(SPAETER))
  private angefragt = false

  /** Merkt sich, dass gerade eine Sicherungsdatei gespeichert wurde */
  gesichert(jetzt = Date.now()): void {
    this.letzte = jetzt
    schreiben(LETZTE, jetzt)
  }

  /** Blendet die Erinnerung für SICHERUNG_TAGE aus */
  verschieben(jetzt = Date.now()): void {
    this.spaeter = jetzt
    schreiben(SPAETER, jetzt)
  }

  /**
   * Bittet den Browser einmal pro Sitzung, die Daten nicht von selbst zu löschen.
   * Chrome und Edge entscheiden still, Firefox fragt den Nutzer. Ohne Karten fragen
   * wir nicht, damit niemand beim ersten Besuch einen Dialog sieht.
   */
  async dauerhaftAnfordern(): Promise<void> {
    if (this.angefragt) return
    this.angefragt = true
    try {
      if (!navigator.storage?.persist) return
      if (await navigator.storage.persisted()) return
      await navigator.storage.persist()
    } catch {
      // nicht unterstützt, dann bleibt es beim normalen Speicher
    }
  }
}

export const sicherung = new Sicherung()

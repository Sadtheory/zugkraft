// Umzug von Railway zu GitHub Pages: Adressen und die Frage, auf welcher Seite man gerade ist
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)
//
// Beide Seiten zeigen denselben Build. Der Lernstand liegt im Browser und hängt an der
// Adresse, deshalb muss man ihn mit einer Sicherungsdatei mitnehmen.

export const NEUE_ADRESSE = 'https://sadtheory.github.io/zugkraft/'

/** true auf der alten Seite bei Railway */
export function istAlteAdresse(rechner: string): boolean {
  return rechner.endsWith('.up.railway.app')
}

export const ALTE_SEITE = typeof location !== 'undefined' && istAlteAdresse(location.hostname)

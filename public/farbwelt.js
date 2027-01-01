// Setzt die gespeicherte Farbwelt, bevor die Seite gezeichnet wird. Die Wahl selbst steckt in src/farbwelt.svelte.ts.
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)
try {
  var farbwelt = localStorage.getItem('zugkraft-farbwelt')
  if (farbwelt) document.documentElement.dataset.farbwelt = farbwelt
} catch (fehler) {
  // ohne localStorage gilt der Standard
}

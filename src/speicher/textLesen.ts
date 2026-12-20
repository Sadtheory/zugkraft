// Textdateien mit unbekannter Kodierung lesen
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Viele PGN-Dateien, etwa aus ChessBase, sind nicht in UTF-8 gespeichert, sondern
// in der älteren Windows-Kodierung (Windows-1252). Liest man sie als UTF-8, wird aus
// "Grünfeld" etwa "Gr�nfeld". Deshalb gilt: Ist der Inhalt gültiges UTF-8, wird er so
// gelesen, sonst als Windows-1252. Ein UTF-8-BOM am Anfang fällt dabei weg.

/** Dekodiert Bytes als UTF-8 oder, wenn das nicht passt, als Windows-1252 */
export function bytesAlsText(bytes: ArrayBuffer | Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** Liest eine Datei als Text in der passenden Kodierung */
export async function dateiAlsText(datei: Blob): Promise<string> {
  return bytesAlsText(await datei.arrayBuffer())
}

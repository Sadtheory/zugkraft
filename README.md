# Zugkraft

Zugkraft ist eine Web-App, mit der man ein eigenes Schach-Eröffnungsrepertoire per Spaced Repetition trainiert. Die Idee ist von [chessbook.com](https://www.chessbook.com) inspiriert. Zugkraft bindet Lichess ein, damit sich Studien und eigene Partien direkt importieren lassen und der Opening Explorer beim Aufbau des Repertoires hilft.

Der Name verbindet die Zugkraft der Züge auf dem Brett mit dem Nachnamen Kraft.

## Projektidee

1. **Repertoire aufbauen.** Man legt für Weiß und Schwarz fest, welchen Zug man in einer Stellung spielen möchte. Für die Züge des Gegners nimmt man die wichtigsten Antworten auf. Der Lichess Opening Explorer zeigt dabei, welche Antworten in der Praxis häufig vorkommen.
2. **Importieren.** Bestehende Lichess-Studien oder PGN-Dateien werden eingelesen und in einen Repertoirebaum übersetzt. Später sollen auch eigene Lichess-Partien eingelesen werden, um Abweichungen vom Repertoire zu finden.
3. **Trainieren.** Jede eigene Repertoireentscheidung wird zu einer Lernkarte. Die App spielt die Linie bis zur Stellung vor und fragt den eigenen Zug ab. Ein Scheduler auf Basis von FSRS legt fest, wann eine Karte wieder fällig ist.
4. **Auswerten.** Nach Partien auf Lichess zeigt die App, an welcher Stelle man vom Repertoire abgewichen ist, und setzt diese Karten wieder auf fällig.

## Theorie-Auswertung

Sobald man mit Lichess verbunden ist, lädt Zugkraft die letzten Partien (einstellbar zwischen 20 und 100) und prüft sie Zug für Zug gegen die Lichess-Meisterdatenbank.

- **Theorie** ist, was in Meisterpartien gespielt wurde. Eine Stellung gilt als Theorie ab 10 Meisterpartien. Ein Zug gilt als Theorie, wenn er dort mindestens 3-mal und in mindestens 1 % der Partien vorkam.
- **Theorietiefe** ist die Zahl der Züge, bis entweder die Theorie endet oder ein Spieler sie mit einem Zug verlässt. Die App merkt sich, ob man selbst oder der Gegner abgewichen ist.
- **Rückmeldung:** Die App fasst zusammen, wie weit man im Schnitt in der Theorie war und wie viele Punkte man holt, wenn man in der Theorie bleibt oder sie selbst verlässt. Sie nennt Eröffnungen, in denen man gut ist, und Eröffnungen, in denen man sich verbessern muss. Wiederkehrende eigene Abweichungen zeigt sie auf dem Brett mit einem grünen Pfeil für den Theoriezug und einem roten für den eigenen Zug.
- Abgefragte Stellungen werden in IndexedDB zwischengespeichert. Lichess erlaubt nur eine Anfrage nach der anderen, deshalb dauert die erste Auswertung ein paar Minuten und jede weitere geht schnell.

Der Code dazu liegt in `src/analyse/` und `src/components/TheorieAnalyse.svelte`.

## Tech-Stack

| Bereich | Wahl | Zweck |
|---|---|---|
| Build | [Vite](https://vitejs.dev) mit TypeScript | schneller Dev-Server und statischer Build |
| Oberfläche | [Svelte 5](https://svelte.dev) | Komponenten für Brett, Explorer, Editor und Training |
| Regeln | [chess.js](https://github.com/jhlywa/chess.js) | legale Züge, SAN, FEN und PGN |
| Brett | [chessground](https://github.com/lichess-org/chessground) | das Brett von Lichess |
| Wiederholung | [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | FSRS-Scheduler für die Lernkarten |
| Speicher | IndexedDB | Repertoire und Lernstand lokal im Browser |
| Lichess | OAuth mit PKCE und die [Lichess-API](https://lichess.org/api) | Login, Studien, Partien und Opening Explorer |

Die App braucht kein eigenes Backend. Lichess erlaubt OAuth mit PKCE ohne registrierte Client-ID, daher läuft der Login vollständig im Browser.

## Projektstruktur

```
src/
  main.ts                 Einstieg, hängt die Svelte-App ein
  App.svelte              Hauptansicht mit Kopfzeile, Brett und Explorer
  components/             Svelte-Komponenten (Schachbrett, Explorer, TheorieAnalyse)
  analyse/theorie.ts      Meistertheorie abfragen und zwischenspeichern
  analyse/partieAnalyse.ts  Partien Zug für Zug gegen die Theorie prüfen
  analyse/rueckmeldung.ts Stärken, Schwächen und Tipps formulieren
  board/brett.ts          chessground mit chess.js verbinden
  repertoire/typen.ts     Datenmodell für Repertoire und Lernkarten
  repertoire/pgnImport.ts PGN in Repertoirezüge übersetzen
  srs/scheduler.ts        FSRS-Scheduler für die Lernkarten
  training/sitzung.ts     Ablauf einer Trainingsrunde
  lichess/auth.ts         OAuth mit PKCE
  lichess/api.ts          Studien, Partien und Opening Explorer
  lichess/anmeldung.svelte.ts  gemeinsamer Anmeldezustand
  speicher/db.ts          IndexedDB-Zugriff
```

## Hosting

Die App läuft auf [Railway](https://railway.com). Railway baut bei jedem Push auf `main` mit `npm run build` und liefert den Ordner `dist` mit `serve` als Single-Page-App aus (siehe `railway.json`). Die Node-Version steht in `.node-version`.

Der Lichess-Login braucht dafür keine Einstellung, weil die Rückleitungsadresse aus der aktuellen Adresse der Seite gebildet wird.

## Lokal entwickeln

Voraussetzung ist [Node.js](https://nodejs.org) ab Version 22.

```powershell
npm install
```

```powershell
npm run dev
```

Danach läuft die App unter http://localhost:5173.

## Stand

Dies ist das Grundgerüst. Das Brett, der Lichess-Login und der Opening Explorer (nur mit Login) sind in der Oberfläche zu sehen. Datenmodell, Scheduler und PGN-Import sind angelegt, aber noch nicht angebunden. Die nächsten Schritte sind ein Repertoire-Editor, die Trainingsansicht und der Import von Studien mit Varianten.

## Hinweis

Das Grundgerüst wurde mit Unterstützung von Claude Opus 5.5 (Anthropic) erstellt.

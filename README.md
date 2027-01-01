# Zugkraft

Zugkraft ist eine Web-App, mit der man ein eigenes Schach-Eröffnungsrepertoire per Spaced Repetition trainiert. Die Idee ist von [chessbook.com](https://www.chessbook.com) inspiriert. Zugkraft bindet Lichess ein, damit sich Studien und eigene Partien direkt importieren lassen und der Opening Explorer beim Aufbau des Repertoires hilft.

Der Name verbindet die Zugkraft der Züge auf dem Brett mit dem Nachnamen Kraft.

## Projektidee

1. **Repertoire aufbauen.** Man legt für Weiß und Schwarz fest, welchen Zug man in einer Stellung spielen möchte. Für die Züge des Gegners nimmt man die wichtigsten Antworten auf. Der Lichess Opening Explorer zeigt dabei, welche Antworten in der Praxis häufig vorkommen.
2. **Importieren.** Bestehende Lichess-Studien oder PGN-Dateien werden eingelesen und in einen Repertoirebaum übersetzt.
3. **Trainieren.** Jede eigene Repertoireentscheidung wird zu einer Lernkarte. Die App spielt die Linie bis zur Stellung vor und fragt den eigenen Zug ab. Ein Scheduler auf Basis von FSRS legt fest, wann eine Karte wieder fällig ist.
4. **Auswerten.** Nach Partien auf Lichess zeigt die App, an welcher Stelle man vom Repertoire abgewichen ist und wo eine Antwort fehlt. Die betroffenen Karten lassen sich sofort wieder fällig setzen.

## Abgleich mit dem eigenen Repertoire

Im Reiter „Partien“ unter „Mein Repertoire“ lädt Zugkraft die letzten Lichess-Partien (20 bis 200) und prüft sie Zug für Zug gegen die eigenen Lernkarten. Stellungen werden über die gekürzte FEN verglichen, Zugumstellungen zählen also mit. Jede Partie bekommt einen von fünf Befunden:

- **im Repertoire:** Man hat alle Repertoirezüge gespielt, bis das Repertoire oder die Partie zu Ende war.
- **abgewichen:** Man hat selbst einen anderen Zug gespielt als die Karte vorgibt.
- **Lücke:** Der Gegner hat einen Zug gespielt, auf den das Repertoire keine Antwort hat.
- **kein Repertoire:** Für diese Farbe gibt es keine Karten.
- **bewusst anders:** Man ist vor der Zuggrenze abgewichen oder hat die Abweichung als Absicht markiert.

Gleiche Abweichungen und Lücken aus mehreren Partien werden zusammengefasst und nach Häufigkeit sortiert, jeweils mit den geholten Punkten. Eine Abweichung zeigt das Brett mit grünem Pfeil für den Repertoirezug und rotem für den gespielten. „Fehler – üben“ setzt die Karte sofort auf fällig.

Nicht jede Abweichung ist ein Fehler. Wer neben Sizilianisch auch mal zum Ausprobieren 1...c6 spielt, hat bewusst entschieden. Dafür gibt es zwei Wege:

- **Zuggrenze:** „Abweichungen zählen ab Zug …“ legt fest, ab welchem eigenen Zug ein anderer Zug als Fehler gilt. Standard ist Zug 2, denn der erste Zug ist fast immer die Wahl der Eröffnung. Wer oft verschiedene Eröffnungen spielt, stellt die Grenze höher.
- **War Absicht:** Der Knopf nimmt eine einzelne Abweichung aus der Liste. Sie steht dann unter „Bewusst anders gespielt“, wo „Doch ein Fehler“ sie zurückholt.

Hat man in derselben Stellung Karten aus mehreren Repertoires, etwa 1...c5 und 1...e6, gelten alle diese Züge als richtig. Grenze und Absichten merkt sich der Browser, der Abgleich rechnet ohne neues Laden sofort neu. Bei einer Lücke springt „Antwort ergänzen“ mit der Stellung in den Repertoire-Editor, wo man die eigene Antwort spielt und übernimmt.

Der Abgleich braucht nur den Partienabruf und keine Explorer-Anfragen, er ist deshalb in Sekunden fertig. Der Code dazu liegt in `src/analyse/repertoireAbgleich.ts` und `src/components/RepertoireAbgleich.svelte`.

## Theorie-Auswertung

Im Reiter „Partien“ unter „Meistertheorie“ lädt Zugkraft die letzten Partien (einstellbar zwischen 20 und 100) und prüft sie Zug für Zug gegen die Lichess-Meisterdatenbank.

- **Theorie** ist, was in Meisterpartien gespielt wurde. Eine Stellung gilt als Theorie ab 10 Meisterpartien. Ein Zug gilt als Theorie, wenn er dort mindestens 3-mal und in mindestens 1 % der Partien vorkam.
- **Theorietiefe** ist die Zahl der Züge, bis entweder die Theorie endet oder ein Spieler sie mit einem Zug verlässt. Die App merkt sich, ob man selbst oder der Gegner abgewichen ist.
- **Rückmeldung:** Die App fasst zusammen, wie weit man im Schnitt in der Theorie war und wie viele Punkte man holt, wenn man in der Theorie bleibt oder sie selbst verlässt. Sie nennt Eröffnungen, in denen man gut ist, und Eröffnungen, in denen man sich verbessern muss. Wiederkehrende eigene Abweichungen zeigt sie auf dem Brett mit einem grünen Pfeil für den Theoriezug und einem roten für den eigenen Zug.
- Abgefragte Stellungen werden in IndexedDB zwischengespeichert. Lichess erlaubt nur eine Anfrage nach der anderen, deshalb dauert die erste Auswertung ein paar Minuten und jede weitere geht schnell.

Der Code dazu liegt in `src/analyse/` und `src/components/TheorieAnalyse.svelte`.

## Training mit Lernkarten

Jede Lernkarte fragt einen eigenen Zug in einer Stellung ab. Karten entstehen auf zwei Wegen:

- **Linie lernen:** Man spielt auf dem Brett eine Linie ab der Grundstellung und speichert sie mit „als Weiß“ oder „als Schwarz“ in der Leiste direkt unter dem Brett. Die Leiste steht immer da, die Knöpfe gehen ab dem ersten Zug. Jeder eigene Zug der Linie wird eine Karte.
- **Einstieg:** Ohne Karten begrüßt Zugkraft mit drei Wegen (`src/components/Willkommen.svelte`), am Computer im Reiter Training, am Handy über dem Brett. „Beispiel ausprobieren“ legt das Repertoire „Beispiel: Italienisch“ mit sieben Karten für Weiß an und startet sofort. „Lichess-Studie importieren“ öffnet den Import, wer sich dort anmeldet, landet danach wieder im Import. „Eigene Züge eingeben“ führt in der Leiste unter dem Brett weiter. Leere Bereiche bleiben bis zur ersten Karte ausgeblendet. Nach der ersten Runde erklärt Zugkraft, wie es weitergeht. Eigene Züge landen nie im Beispiel-Repertoire.
- **Lesbarkeit:** Die Schrift wächst mit der Bildschirmbreite (16 bis 20 px) und kommt aus drei Größen in `src/style.css`, keine unter 14 px. Text hat mindestens 4,5:1 Kontrast. `e2e/lesbarkeit.spec.ts` prüft Schriftgröße und abgeschnittene Elemente.
- **Nichts fällig:** Statt eines grauen Knopfs sagt ein Kasten, wann es weitergeht, etwa „Die nächste Wiederholung ist morgen fällig.“
- **Partien** braucht eine Lichess-Anmeldung. Ohne Anmeldung zeigt der Reiter ein Schloss.
- **Aus der Theorie-Auswertung** (Reiter „Partien“, „Meistertheorie“): Eigene Abweichungen lassen sich einzeln oder alle auf einmal übernehmen. Die Karte fragt dann den Theoriezug ab.

Pro Farbe gibt es in jeder Stellung höchstens eine Karte. Kommt dieselbe Stellung noch einmal, bleibt die vorhandene Karte mit ihrem Lernstand erhalten.

Im Training spielt das Brett die Linie bis zur Stellung vor, dann zieht man selbst. Ein richtiger Zug zählt als „Good“. Nach einem Hinweis oder mehr als 20 Sekunden Bedenkzeit zählt er als „Hard“. Ein falscher Zug zählt als „Again“: Das Brett nimmt ihn zurück, zeigt den richtigen Zug mit einem Pfeil, und die Karte kommt am Ende der Runde noch einmal. [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) plant daraus die nächste Wiederholung. Karten und Lernstand liegen lokal in IndexedDB.

**Neue Karten werden erst gezeigt.** Eine Karte, die man noch nie gesehen hat, zeigt ihren Zug als grünen Pfeil. Man spielt ihn nach, das wird nicht bewertet. Abgefragt wird die Karte am Ende der Runde, erst dann plant FSRS sie ein. So muss man nie raten, und ein Fehler beim ersten Kontakt verdirbt nicht den Lernplan.

**Tageslimit für neue Karten.** Pro Tag kommen höchstens 20 neue Karten ins Training, einstellbar unter den Kacheln (5, 10, 20, 30, 50, 100 oder ohne Limit). Fällige Wiederholungen kommen immer dran. Neue Karten folgen der Reihenfolge der Varianten, man lernt eine Linie also von vorn nach hinten. Ein großer Import wird so zu einem Plan über mehrere Tage. Der Zähler für heute gelernte Karten beginnt jeden Tag um Mitternacht neu und liegt wie das Limit in `localStorage`.

Am Reiter „Training“ zeigt die blaue Zahl die fälligen Wiederholungen, die grüne Zahl mit Plus die neuen Karten für heute. Unter „Deine Karten“ steht bei jeder Gruppe, wie viele Karten sie hat, wie viele davon fällig und wie viele neu sind.

**Rückblick nach der Runde.** Am Ende einer Runde listet „Das hattest du falsch“ jede falsch beantwortete Karte mit dem richtigen Zug und dem, was man stattdessen gespielt hat. Ein Klick legt die Stellung aufs Brett und zeigt den richtigen Zug als grünen Pfeil, mit „Vor“ lässt er sich nachspielen.

**Schwierige Karten.** FSRS zählt in `lapses`, wie oft eine gelernte Karte falsch beantwortet wurde. Fehler beim ersten Lernen zählen nicht. Ab dreimal Vergessen gilt eine Karte als schwierig. Unter „Deine Karten“ trägt sie ein ⚑ mit der Zahl, etwa „⚑ 3×“, und jede Gruppe zeigt, wie viele schwierige Karten sie hat. Gibt es im gewählten Bereich schwierige Karten, steht unter dem Tageslimit ein Kasten mit „▶ Üben“. Er übt genau diese Karten, auch wenn sie noch nicht fällig sind, wie „▶ Üben“ bei einem Ordner.

Am Handy scrollt die Kopfzeile mit, damit sie nie die oberste Brettreihe verdeckt. Das Training blendet dort Zugliste, Eröffnungen, Engine, Brettknöpfe und Reiter aus. So stehen Brett, Fortschritt, Frage und „Hinweis“ ohne Scrollen auf dem Bildschirm. Beenden geht über den Knopf „Beenden“.

Der Code dazu liegt in `src/components/Training.svelte`, `src/training/sitzung.ts`, `src/srs/tagesplan.ts`, `src/lernen/kartei.svelte.ts` und `src/repertoire/karten.ts`.

### Export und Import

Unter „Sichern und übertragen“ im Trainingsreiter lassen sich alle Karten samt Lernstand mit „Sicherung speichern“ als JSON-Datei (`zugkraft-lernkarten-JJJJ-MM-TT.json`) speichern und auf einem anderen Gerät oder in einem anderen Browser mit „Sicherung einlesen“ wieder einlesen. Wer dort eine PGN wählt, bekommt den Hinweis auf den Import im Repertoire-Reiter. Beim Einlesen prüft die App jede Karte, indem sie die Linie nachspielt. Karten mit illegalen Zügen werden mit Grund gemeldet und nicht übernommen. Beim Zusammenführen gilt:

- Eine Stellung, die es in der Kartei noch nicht gibt, kommt neu dazu.
- Bei derselben Karte gewinnt der Lernstand mit der jüngeren letzten Wiederholung.
- Lernt man in derselben Stellung schon einen anderen Zug, bleibt die vorhandene Karte und die importierte wird übersprungen.

Der Code dazu liegt in `src/lernen/austausch.ts` und `src/components/KartenAustausch.svelte`.

### Schutz vor Datenverlust

Alle Karten liegen nur im Browser. Wird der Speicher knapp, darf der Browser sie löschen, Safari sogar nach einigen Wochen ohne Besuch. Zugkraft schützt den Lernstand auf zwei Wegen:

- Sobald es Karten gibt, bittet die App mit `navigator.storage.persist()` um dauerhaften Speicher. Chrome und Edge entscheiden still, Firefox fragt den Nutzer.
- Ab 20 Karten erscheint im Training der Hinweis „Sichere deine Karten“ mit „Jetzt sichern“ und „Später“. Nach einer Sicherung oder einem „Später“ schweigt er 30 Tage. Jede Sicherung über „Sicherung speichern“ zählt mit.

Der Code dazu liegt in `src/lernen/sicherung.svelte.ts`.

## Repertoire-Editor

Der Reiter „Repertoire“ zeigt das gerade offene Repertoire als Zugbaum. Der Baum entsteht aus den Lernkarten. Eigene Züge stehen fett, Gegnerzüge grau, und ein Punkt markiert fällige Karten. Linien ohne Abzweigung stehen in einer Zeile, Abzweigungen folgen eingerückt darunter.

- Ein Klick auf einen Zug stellt die Stellung aufs Brett.
- Spielt man von dort weiter, gleicht der Editor die Linie mit dem Repertoire ab. Neue eigene Züge lassen sich mit „Ins Repertoire übernehmen“ als Karten anlegen.
- Weicht ein eigener Zug vom Repertoire ab, bietet der Editor an, ihn zu ersetzen. Der alte Zweig verlässt dann dieses Repertoire, nach einer Rückfrage.
- „Zweig löschen“ nimmt alle Karten ab dem gewählten Zug aus dem Repertoire, ebenfalls nach einer Rückfrage. Samt Lernstand gelöscht wird eine Karte erst, wenn sie in keinem anderen Repertoire mehr steht.

Der Code dazu liegt in `src/repertoire/baum.ts`, `src/components/RepertoireEditor.svelte` und `src/components/BaumZweig.svelte`.

### Bibliothek: Ordner, Repertoires und Kapitel

Pro Farbe kann es beliebig viele Repertoires geben, etwa ein ganzes 1. e4-Repertoire und ein kleines Experiment mit der London. Ein Klick auf den Namen oben im Reiter öffnet die Bibliothek. Dort legt man Ordner und Repertoires an, benennt sie um, verschiebt sie und löscht sie.

- **Gemeinsame Karten:** Gleicher Zug in gleicher Stellung ist genau eine Karte mit einem Lernstand, auch wenn er in mehreren Repertoires steht. Innerhalb eines Repertoires gibt es pro Stellung einen eigenen Zug, verschiedene Repertoires dürfen verschiedene Züge haben.
- **Kapitel:** Ein Kapitel beginnt bei einer Stellung, etwa „gegen Sizilianisch“ ab 1. e4 c5. Alle Linien ab dort gehören dazu, auch neue. „+ Kapitel ab hier“ legt eins an der Stellung auf dem Brett an, „Vorschläge“ schlägt Kapitel nach den Lichess-Namen vor. Ein Klick auf ein Kapitel filtert den Baum. Bis sechs Kapitel stehen als Knöpfe da, ab sieben wird daraus eine Auswahlliste.
- **Übernehmen von Spielern und Import** fragen nach dem Ziel: ein neues oder ein vorhandenes Repertoire. Kapitel einer Lichess-Studie werden auf Wunsch Kapitel im Repertoire.
- **Training:** „Training starten“ mischt die fälligen Karten aller Repertoires oder fragt nur einen gewählten Ordner, ein Repertoire oder ein Kapitel ab. „▶ Üben“ fragt einen Bereich ganz ab. Die Frage zeigt, aus welchem Repertoire die Karte stammt, und der Zug eines anderen Repertoires zählt nicht als Fehler.
- **Löschen in Teilen:** Unter „Deine Karten“ im Training löscht × eine ganze Gruppe: einen Ordner samt Repertoires, ein Repertoire, ein Kapitel, eine Eröffnung oder eine Variante. Im Editor löscht „Mit Zügen löschen“ ein Kapitel samt allen Zügen, „Auflösen“ entfernt nur die Einteilung. Vorher sagt eine Rückfrage, wie viele Karten verschwinden. Karten, die auch in einem anderen Repertoire stehen, bleiben dort samt Lernstand.
- **Feste Ordner „Weiß“ und „Schwarz“:** Diese beiden Ordner gibt es immer, auch leer. Man kann sie umbenennen, aber nicht löschen. Ein × im Training leert sie nur. Beim Import und beim Übernehmen von einem Spieler schlägt „Im Ordner“ den Ordner der gewählten Farbe vor, bis man selbst einen anderen wählt. Leere Ordner erscheinen im Training nicht.
- Karten ohne ausdrückliches Ziel landen im Repertoire „Eigene Linien“ im Ordner ihrer Farbe. Frühere Repertoires „Weiß“ und „Schwarz“ ohne Ordner ziehen beim Start dorthin um und heißen dann ebenfalls „Eigene Linien“. Die Sicherungsdatei enthält Ordner, Repertoires und Kapitel. Feste Ordner aus einer Sicherung gehen in die eigenen festen Ordner.

Der Code dazu liegt in `src/lernen/bibliothek.svelte.ts`, `src/repertoire/kapitel.ts`, `src/components/Bibliothek.svelte` und `src/components/RepertoireZiel.svelte`.

### Import aus Lichess-Studien und PGN

Über „Importieren“ im Repertoire-Reiter kommen ganze Repertoires mit allen Varianten in die Kartei:

- **Lichess-Studie:** Link zur Studie oder zu einem einzelnen Kapitel einfügen. Öffentliche Studien gehen ohne Anmeldung. Angemeldet listet Zugkraft auch die eigenen, privaten Studien.
- **PGN:** eine oder mehrere `.pgn`-Dateien wählen oder PGN-Text einfügen. Dateien in UTF-8 und in der älteren Windows-Kodierung (etwa aus ChessBase) werden erkannt, Umlaute und ß stimmen in beiden Fällen.

**Aufteilung der Karten.** Hat die Quelle Kapitel, also mindestens zwei Partien mit eigenem Namen, werden sie Kapitel im Repertoire, in der Reihenfolge der Datei. Der Name kommt aus `ChapterName` oder dem `Event`. Bei ChessBase-Dateien stehen die Titel oft unter `White` und `Black`, etwa „Abtauschvariante“ und „7.Lc4 & 12.Dd2 Teil 1“. Daraus wird „Abtauschvariante: 7.Lc4 & 12.Dd2 Teil 1“. Erst danach zählt der `Opening`-Kopf. Ein `Event`, das alle Partien teilen, gilt nicht als Kapitelname, es ist meist der Name der ganzen Datei. In der Vorschau wählt „Alle Kapitel“ alle Kapitel auf einmal an oder ab und stellt sie gemeinsam auf Weiß oder Schwarz. Platzhalter wie „N/A“, „?“ oder „NN“ zählen nicht als Name. Hat ein Kapitel so keinen Namen, nimmt Zugkraft den Lichess-Namen am Ende seiner Hauptlinie und markiert ihn mit „Lichess“. Mit ✎ lässt sich jeder Kapitelname vor dem Übernehmen ändern. Jedes Kapitel beginnt mit dem Zug, in dem seine Hauptlinie sich von den anderen trennt. Der gemeinsame Stamm davor, etwa 1. d4 Nf6 2. c4 g6, steht unter „Ohne Kapitel“. Hat die Quelle keine Kapitel, teilen die Lichess-Namen die Karten auf: Jede Karte trägt den Namen ihrer Stellung, etwa „Grünfeld Defense: Exchange Variation“. Auch innerhalb eines Kapitels sortieren diese Namen weiter.

Ein eigener PGN-Parser (`src/repertoire/pgn.ts`) liest den ganzen Variantenbaum, Kommentare in geschweiften Klammern, Bewertungszeichen und Zugnummern. Lichess-Befehle wie Pfeile (`[%cal …]`) fallen weg. Illegale Züge werden mit ihrer Stelle gemeldet, nur die betroffene Variante fehlt dann. Kapitel mit eigener Startstellung (Aufgaben, Endspiele) werden übersprungen, weil eine Lernkarte die Linie ab der Grundstellung braucht.

Import und Übernehmen von Spielern bekommen den ganzen Reiter, das übrige Repertoire ist solange ausgeblendet. Vor dem Übernehmen zeigt eine Vorschau jedes Kapitel mit der Zahl seiner Linien und Karten. Die Farbe kommt aus dem `Orientation`-Kopf von Lichess und lässt sich je Kapitel ändern. Dabei gilt:

- Jeder eigene Zug wird eine Karte, ein Kommentar dazu erscheint im Training als Erklärung.
- Stehen in einer Stellung mehrere eigene Züge, gilt der erste, also meist der Zug der Hauptvariante.
- Lernt man in einer Stellung schon einen anderen Zug, bleibt die vorhandene Karte. Die Karten hinter dem abweichenden Zug übernimmt Zugkraft dann auch nicht, damit keine Karten für eine nicht gespielte Linie entstehen.

Die Oberfläche dazu steckt in `src/components/RepertoireImport.svelte`.

## Durch Linien und Partien klicken

Mit den Pfeiltasten geht man auf dem Brett Zug für Zug zurück (←) und vor (→), Pos1 und Ende springen an den Anfang und ans Ende. Unter dem Brett gibt es dafür auch die Knöpfe „Zurück“ und „Vor“. Das Brett merkt sich die Linie: Nimmt man Züge zurück, stehen sie grau in der Zugliste und lassen sich mit → oder per Klick wieder vorspielen. Ein Klick auf einen Zug in der Liste springt direkt dorthin.

Beim Vorgehen zählen der nächste Zug der gemerkten Linie und die Züge aus dem eigenen Repertoire. Im Reiter „Repertoire“ gilt die dort gezeigte Farbe, sonst beide. Gibt es zwei oder mehr Fortsetzungen, erscheint ein Fenster „Welcher Zug?“. Darin wählt man mit ↑ und ↓ und bestätigt mit Enter, mit → oder per Mausklick. Die Ziffern 1 bis 9 wählen direkt, Esc schließt das Fenster. Ist die Ansicht „Von Spieler übernehmen“ mit einer Vorschau offen, zählen auch die Züge dieser Person, so lässt sich das fremde Repertoire vor dem Übernehmen Zug für Zug durchgehen. Im Reiter „Explorer“ kommen dessen Züge mit ihrem Anteil dazu, die häufigsten zuerst. Das klappt auch in Stellungen, die nicht ab der Grundstellung entstanden sind. Gibt es dort vier oder mehr Fortsetzungen, erscheint kein Fenster, sondern → spielt gleich den meistgespielten Zug. Hat man zuvor Züge zurückgenommen, folgt → stattdessen der gemerkten Linie.

Im Reiter „Repertoire“ wechseln ↑ und ↓ zwischen den Varianten des Baums: Von der Stellung aufwärts wird die nächste Abzweigung gesucht und dort der vorige oder nächste Zug genommen. Der aktuelle Zug im Baum bleibt dabei im Blick. Ist die Spieler-Vorschau offen, gelten ↑ und ↓ für ihren Baum, und der Zug auf dem Brett ist dort markiert. Im Namensfeld dieser Ansicht und während des Ladens steuern die Pfeiltasten ebenfalls das Brett.

Der Knopf „Grundstellung“ vergisst die gemerkte Linie und beginnt frisch, die Taste Pos1 springt nur an den Anfang und behält sie.

Im Training blättert ← in der Linie der Karte zurück, → wieder vor bis zur Frage. Nur in der Frage-Stellung nimmt das Brett einen Zug an, die Antwort bleibt also verborgen. Die Zugliste links zeigt im Training nur die Züge auf dem Brett, nie die gemerkten Folgezüge. Die fälligen Karten kommen nach Varianten gebündelt: erst Weiß, dann Schwarz, und innerhalb einer Farbe Zug für Zug nach der Linie. Setzt eine Karte die Variante der vorigen fort, bleibt die Stellung stehen und nur der neue Gegnerzug wird vorgespielt. Während die Linie vorgespielt wird, überspringt → das Vorspielen, und bei Karten mit Erklärung ersetzt → den Knopf „Weiter“.

Der Knopf „Hinweis“ oder die Taste H verrät nicht den Zug: Er markiert nur grün das Feld, auf dem die gesuchte Figur landen soll, bei einer Rochade die Zielfelder von König und Turm. Eine richtige Antwort mit Hinweis zählt als schwer. Während einer Runde steht der Status direkt über dem Brett. Nach einem falschen Zug erscheint oben auf dem Brett ein kurzer Hinweis, der falsche Zug bekommt einen roten Pfeil und der richtige einen grünen. Hat eine Karte eine Erklärung, legt sich nach der Antwort eine Karte mit Erklärung und „Weiter“ mitten auf das Brett. Weiter geht es mit Enter, Leertaste, → oder einem Klick bzw. Tipp, am Handy also ohne Scrollen.

Unter „Deine Karten“ stehen die Karten in Ordnern: erst Weiß und Schwarz, darin die Eröffnung, darin die Variante. Den Namen liefert die Karte, wenn sie einen Lichess-Namen wie „Sicilian Defense: Najdorf Variation“ trägt. Karten derselben Linie erben ihn. Ohne Namen benennen die ersten Züge der Linie den Ordner. Der Knopf „▶ Üben“ neben jedem Ordner fragt alle seine Karten ab, auch die noch nicht fälligen, etwa zur Vorbereitung auf einen Gegner. Richtige Antworten ändern dabei den Lernplan nicht, Fehler werden gespeichert, damit die Karte im normalen Training früher wiederkommt.

Im Reiter „Partien“ legt „Auf dem Brett“ eine eigene Partie auf das Brett, an der Stelle, an der sie das Repertoire verlassen hat. Von dort geht man mit den Pfeiltasten durch die ganze Partie. ↑ und ↓ springen in beiden Auswertungen („Mein Repertoire“ und „Meistertheorie“) zum vorigen oder nächsten Eintrag und legen ihn gleich aufs Brett, mitsamt der Linie ab der Grundstellung.

## Eröffnungsbaum

Links unter der Zugliste ordnet der Kasten „Eröffnungen“ die Linien nach ihren Lichess-Namen. Die Regel: Ändert sich nach einem Zug der Name, den Lichess der Stellung gibt, beginnt ein neues Blatt. Stellungen ohne eigenen Namen erben den Namen davor. Springt Lichess auf einen allgemeineren Namen zurück, etwa nach 3. d4 wieder auf „Sicilian Defense“, entsteht kein neues Blatt. Links stehen nur Namen. Ein Klick stellt die Linie aufs Brett und markiert ihren Zug rechts im Zugbaum.

Sonst zeigt der Baum das eigene Repertoire, mit einem Schalter für Weiß und Schwarz. In der Spieler-Vorschau zeigt er nur die Eröffnungen, die die Person gespielt hat, passend zu den Reglern der Vorschau. Im Training ist er nicht anklickbar.

Die Namen stammen aus der freien Eröffnungsliste von Lichess ([lichess-org/chess-openings](https://github.com/lichess-org/chess-openings), CC0). `scripts/eroeffnungen-erzeugen.mjs` macht daraus `src/daten/eroeffnungen.json` (Stellung → Name). Die App lädt diese Datei erst, wenn der Baum sie braucht.

## PGN-Export

Ein Repertoire lässt sich als PGN-Datei herunterladen, für eine Lichess-Studie oder für ChessBase. Im Repertoire-Editor exportiert „↓ Als PGN-Datei“ die gewählte Farbe, in der Spieler-Vorschau „↓ Als PGN-Datei“ das Repertoire der anderen Person. Jede Linie kommt in das Kapitel des Lichess-Namens, unter dem sie endet, wie im Eröffnungsbaum. Abzweigungen innerhalb eines Kapitels werden Varianten. Jedes Kapitel trägt Eröffnung, Kapitelname (`ChapterName`) und Brettausrichtung im Kopf, Kommentare der Lernkarten und der Vorschau kommen mit. Eine Lichess-Studie fasst höchstens 64 Kapitel, darauf weist die Meldung nach dem Export hin.

### Direkt an eine Lichess-Studie senden

„→ Als Lichess-Studie“ in der Spieler-Vorschau und „→ Als Lichess-Studie“ im Repertoire-Editor schicken dieselben Kapitel direkt zu Lichess. Wahlweise entsteht eine neue Studie (Name und Sichtbarkeit frei, Standard privat) oder die Kapitel kommen in eine bestehende. Bei einer neuen Studie löscht Zugkraft danach das leere Startkapitel, das Lichess mitliefert. Mehr als 63 Kapitel verteilt Zugkraft auf mehrere Studien mit „(Teil 2)“ und so weiter. Dafür braucht die Anmeldung das Recht `study:write`. Wer sich früher nur mit `study:read` angemeldet hat, bekommt im Fenster den Knopf „Neu anmelden“. Lichess erlaubt 30 neue Studien am Tag.

## Repertoire von einem Spieler übernehmen

Im Reiter „Repertoire“ öffnet der Knopf „Von Spieler übernehmen“ eine Ansicht, mit der man das Repertoire einer anderen Person übernimmt. Man gibt ihren Lichess-Namen ein, wählt die Farbe, die Zeitkontrollen und wie viele Partien (100, 300 oder 1000) geladen werden. Zugkraft lädt die öffentlichen Partien und legt sie zu einem Zugbaum mit Statistik zusammen.

Danach wählt man den Einstieg, etwa „Schwarz gegen 1. e4“, und welcher Zug genommen wird, wenn die Person am Zug ist:

- **Häufigste:** der Zug, den sie in dieser Stellung am öftesten spielt.
- **Erfolgreichste:** der Zug, mit dem sie hier die meisten Punkte holt. Ein Zug mit wenigen Partien wird dabei vorsichtig bewertet, damit ein einzelner Sieg nicht als 100 % zählt.
- **Neueste:** der Zug aus ihrer jüngsten Partie in dieser Stellung.

Für die Gegnerzüge bleiben alle Antworten, die oft genug vorkamen. Zwei Regler legen fest, bis zu welchem Zug übernommen wird und wie viele Partien eine Linie mindestens braucht. Die Vorschau zeigt den Baum mit Statistik, ein Klick auf einen Zug zeigt die Stellung auf dem Brett. Übernommen werden nur neue Karten. Wo man selbst schon etwas anderes spielt, bleibt das eigene Repertoire unverändert. Jede Karte bekommt eine Erklärung, die im Training erscheint, etwa wie oft die Person den Zug gespielt hat und wie viele Punkte er brachte.

Der Code liegt in `src/analyse/dieb.ts` und `src/components/RepertoireDieb.svelte`. Die Prüfung gegen die Kartei teilt sich die Ansicht mit dem PGN-Import (`src/repertoire/vorschau.ts`).

## Explorer und Stockfish

Im Reiter „Explorer“ lässt sich jeder Zug der Liste anklicken, er wird dann auf dem Brett gespielt. So kann man sich durch die häufigsten Fortsetzungen klicken. Während des Trainings ist das gesperrt.

Unter dem Brett schaltet ein Regler **Stockfish 19** ein und aus. Die Engine läuft vollständig im Browser des Nutzers in einem Web Worker, es gibt keinen Server dafür. Die Einstellung merkt sich der Browser.

- Die Engine rechnet immer die Stellung auf dem Brett, bis Tiefe 24, und hält dann an, um Akku und Lüfter zu schonen.
- Angezeigt werden die Bewertung aus Sicht von Weiß mit einem Balken für die Gewinnchancen, die drei besten Linien und ein blauer Pfeil für den besten Zug. Ein Klick auf eine Linie spielt ihren ersten Zug.
- Im Training pausiert die Engine und zeigt keinen Pfeil, damit sie die Antwort nicht verrät.
- Ist die Engine an, wird das Brett etwas kleiner, damit die ganze Analyse ohne Scrollen sichtbar bleibt.
- Ausgeschaltet wird der Worker ganz beendet und braucht weder Speicher noch Rechenzeit.

Genutzt wird die Variante „lite single-threaded“ aus Stockfish.js (etwa 1,8 MB). Sie braucht keine besonderen Server-Header und läuft in jedem aktuellen Browser, auch auf dem Handy. Sie ist schwächer als die volle Engine mit ihrem 94-MB-Netz, aber immer noch weit stärker als jeder Mensch. Die Engine-Dateien liegen unverändert in `public/engine/`, Herkunft, Prüfsummen und Lizenz stehen dort in `HERKUNFT.md` und `COPYING.txt`. Der Code dazu liegt in `src/engine/stockfish.svelte.ts`, `src/components/EngineRegler.svelte` und `src/components/EngineAnzeige.svelte`.

## Farbwelten

Drei Farbwelten stehen zur Wahl: Petrol (Standard), Nachtblau (das ursprüngliche Aussehen) und Nebel (gedämpft hell). Die Knöpfe sind oben rechts in der Kopfzeile, am Handy in der Fußzeile. Die Wahl merkt sich der Browser.

Die Farben stehen in `src/style.css`, umgeschaltet wird in `src/farbwelt.svelte.ts`. `public/farbwelt.js` setzt die Wahl schon vor dem ersten Zeichnen. Neue Styles nutzen die Variablen statt fester Farben. `e2e/farbwelt.spec.ts` misst den Kontrast in allen dreien.

## Sprache

Die Oberfläche ist auf Deutsch. Oben rechts in der Kopfzeile stellt der Schalter „DE | EN“ auf Englisch um, ohne Neuladen. Die Wahl merkt sich der Browser.

  farbwelt.svelte.ts      Farbwelten Petrol, Nachtblau und Nebel
- Jeder Text steht direkt im Code als Paar `t('Deutsch', 'English')` aus `src/sprache/sprache.svelte.ts`. Svelte zeichnet bei einem Wechsel alles neu.
- Gespeicherte Daten bleiben unverändert. Feste Namen wie die Ordner „Weiß“ und „Schwarz“ oder „Eigene Linien“ werden nur in der Anzeige übersetzt.
- Was Zugkraft beim Anlegen selbst benennt, etwa ein neues Repertoire, bekommt den Namen in der gerade gewählten Sprache.
- Die Datenschutzerklärung gibt es auch auf Englisch. Dort steht, dass nur die deutsche Fassung verbindlich ist.
- Eröffnungsnamen kommen von Lichess und sind immer englisch.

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
| Engine | [Stockfish.js 19](https://github.com/nmrugg/stockfish.js) (lite, single-threaded, GPL-3.0) | Analyse lokal im Browser |

Die App braucht kein eigenes Backend. Lichess erlaubt OAuth mit PKCE ohne registrierte Client-ID, daher läuft der Login vollständig im Browser.

## Projektstruktur

```
src/
  main.ts                 Einstieg, hängt die Svelte-App ein
  App.svelte              Hauptansicht mit Kopfzeile, Brett und Explorer
  components/             Svelte-Komponenten (Schachbrett, Training, RepertoireEditor, RepertoireAbgleich, TheorieAnalyse, Explorer)
  engine/stockfish.svelte.ts  Stockfish im Web Worker starten und auswerten
  repertoire/baum.ts      Zugbaum aus Lernkarten bauen und Linien abgleichen
  repertoire/pgn.ts       PGN mit Varianten und Kommentaren lesen, Karten daraus bauen
  lernen/kartei.svelte.ts gemeinsame Kartei aller Lernkarten
  lernen/austausch.ts     Export und Import der Lernkarten als JSON
  repertoire/karten.ts    Lernkarten aus Linien und Abweichungen bauen
  analyse/theorie.ts      Meistertheorie abfragen und zwischenspeichern
  analyse/partieAnalyse.ts  Partien Zug für Zug gegen die Theorie prüfen
  analyse/repertoireAbgleich.ts  Partien gegen die eigenen Lernkarten prüfen
  analyse/rueckmeldung.ts Stärken, Schwächen und Tipps formulieren
  board/brett.ts          chessground mit chess.js verbinden
  repertoire/typen.ts     Datenmodell für Repertoire und Lernkarten
  repertoire/pgnImport.ts PGN in Repertoirezüge übersetzen
  srs/scheduler.ts        FSRS-Scheduler für die Lernkarten
  training/sitzung.ts     Ablauf einer Trainingsrunde
  lichess/auth.ts         OAuth mit PKCE
  lichess/api.ts          Studien, Partien und Opening Explorer
  lichess/anmeldung.svelte.ts  gemeinsamer Anmeldezustand
  sprache/sprache.svelte.ts  Sprachwahl Deutsch oder Englisch
  speicher/db.ts          IndexedDB-Zugriff
```

## Liniennetz

Das Repertoire lässt sich als Netz oder als Liste ansehen. Im Netz ist jede Linie eine Strecke und jeder Zug ein Halt. Die Farbe steht für die Eröffnung, etwa Rot für Offene Spiele und Blau für Sizilianisch (`src/repertoire/familie.ts`). `src/repertoire/netz.ts` berechnet die Anordnung, klappt tiefe Zweige ein und faltet lange Strecken ohne Abzweig. `src/components/Liniennetz.svelte` zeichnet es. „Groß anzeigen“ öffnet es in einem eigenen Fenster. Im Training erscheinen die Linien von heute mit „?“ statt der Lösung, nach der Runde tragen falsch beantwortete Züge ein Kreuz, bei den Partien die Stelle, an der man abgebogen ist.

## Hosting

Die App liegt bei GitHub Pages: [sadtheory.github.io/zugkraft](https://sadtheory.github.io/zugkraft/). Bei jedem Push auf `main` prüft `.github/workflows/pruefung.yml` den Stand und stellt ihn bereit, wenn alle Tests bestehen. Im Repo muss dafür unter Settings → Pages die Quelle „GitHub Actions“ gewählt sein. Alle Pfade sind relativ, die App läuft also unter jeder Adresse.

Die alte Adresse bei Railway zeigt denselben Build mit einem Hinweis auf den Umzug (`src/umzug.ts`, `src/components/Umzug.svelte`). Der Lernstand liegt im Browser und hängt an der Adresse, deshalb nimmt man ihn als Sicherungsdatei mit. Railway liefert `dist` mit `serve` aus (siehe `railway.json`). Ist die alte Seite abgeschaltet, können diese Dateien und der Railway-Abschnitt im Datenschutz weg.

Der Lichess-Login braucht dafür keine Einstellung, weil die Rückleitungsadresse aus der aktuellen Adresse der Seite gebildet wird.

### Sicherheits-Header

GitHub Pages erlaubt keine eigenen Header. Der Build schreibt deshalb die Content-Security-Policy und die Referrer-Policy aus `serve.json` als Meta-Tags in die Seite (siehe `vite.config.ts`). HTTPS erzwingt GitHub. Das Einbetten lässt sich ohne Header nicht verbieten, darum startet `src/main.ts` die App in einem fremden Rahmen nicht.

Der Rest dieses Abschnitts gilt für Railway. `serve` liest die Datei `serve.json` (über `--config ../serve.json`, der Pfad gilt relativ zu `dist`) und schickt bei jeder Antwort diese Header mit:

- **Content-Security-Policy:** Skripte, Stile, Bilder und der Stockfish-Worker kommen nur von der eigenen Seite. Verbindungen sind nur zu `lichess.org` und `explorer.lichess.ovh` erlaubt. So könnte eingeschleuster Code den Lichess-Token nicht an fremde Server schicken. `'wasm-unsafe-eval'` braucht Stockfish für WebAssembly, `'unsafe-inline'` bei den Stilen braucht chessground für die Figurenpositionen. `eval` bleibt verboten.
- **frame-ancestors 'none' und X-Frame-Options: DENY:** Keine fremde Seite darf Zugkraft einbetten.
- **X-Content-Type-Options: nosniff, Referrer-Policy und Permissions-Policy:** Der Browser rät keine Dateitypen, gibt die volle Adresse nicht an fremde Seiten weiter und sperrt Kamera, Mikrofon, Standort und Bezahlen.

Dazu kommt `Cache-Control`: Dateien unter `assets/` tragen einen Hash im Namen und bleiben ein Jahr im Browser. Die Engine bleibt eine Woche. `index.html` wird bei jedem Besuch neu geprüft, damit ein neuer Stand sofort ankommt.

### Als App installieren und offline nutzen

`public/manifest.webmanifest` beschreibt Zugkraft als App mit Namen, Farben und Symbolen. Chrome, Edge und Android bieten dann „Installieren“ an, Zugkraft zeigt dafür in der Fußzeile „Als App installieren“. Auf dem iPhone geht es über „Teilen“ und „Zum Home-Bildschirm“. Die Symbole in `public/` zeigen den Springer aus dem Figurensatz cburnett.

Der Service Worker `public/sw.js` läuft nur im fertigen Build. Die Seite selbst holt er immer zuerst frisch vom Server und nur ohne Netz aus seinem Speicher, so kommt ein Update sofort an. Dateien unter `assets/` und `engine/` liefert er aus dem Speicher, sobald sie einmal geladen wurden. Nach vielen Updates räumt er die ältesten Dateien weg. Anfragen an Lichess laufen an ihm vorbei. Ohne Internet funktionieren Training, Repertoire und Stockfish, nur Explorer, Partien und Studien brauchen eine Verbindung. `sw.js` und das Manifest tragen `Cache-Control: no-cache`, damit ein neuer Service Worker sofort ankommt.

Kommt ein neuer externer Dienst dazu, muss seine Adresse in `connect-src` eingetragen werden, sonst blockiert der Browser die Anfrage.

## Rechtliches

Die Fußzeile der App verlinkt das Schwesterprojekt [Schlagkraft](https://sadtheory.github.io/schlagkraft/), Datenschutz und Lizenzen. Der Reiter „Partien“ weist ebenfalls auf Schlagkraft hin, das aus allen Partiephasen einen Trainingsplan macht. Die Seiten sind auch direkt über `#datenschutz` und `#lizenzen` erreichbar. Ein Impressum gibt es nicht, weil Zugkraft ein kostenloses Hobbyprojekt ohne Werbung ist. Die Kontaktadresse steht in `src/rechtliches/angaben.ts`.

GitHub speichert die IP-Adressen der Besucher aus Sicherheitsgründen, das steht in der Datenschutzerklärung. Solange die alte Seite läuft, verarbeitet Railway Server-Logs im Auftrag. Dafür muss der Auftragsverarbeitungsvertrag (DPA) von Railway im Konto angenommen sein.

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

Brett, Lichess-Login, Opening Explorer, Theorie-Auswertung, das Training mit Lernkarten, der Repertoire-Editor, der Import aus Lichess-Studien und PGN, der Abgleich eigener Partien mit dem Repertoire, die Analyse mit Stockfish 19 im Browser sowie das Übernehmen fremder Repertoires funktionieren.

## Hinweis

Das Grundgerüst wurde mit Unterstützung von Claude Opus 5.5 (Anthropic) erstellt.

Zugkraft steht unter der GNU General Public License Version 3 oder neuer, siehe `LICENSE`. Das ist nötig, weil das Brett chessground und die Engine Stockfish selbst unter der GPL stehen.

Die Engine in `public/engine/` ist Stockfish.js und steht unter der GPL-3.0. Sie wird unverändert ausgeliefert, den Quelltext nennt `public/engine/HERKUNFT.md`.

## Tests

`npm test` startet die Testsuite mit Vitest, `npm run test:watch` lässt sie bei jeder Änderung neu laufen. Die Tests liegen im Ordner `tests` und prüfen die Logik hinter Lernkarten, Wiederholungsplan, Training, Kartenordnern, Repertoirebaum, PGN-Import, Abgleich und Übernehmen von Spielern.

`npm run e2e` startet die End-to-End-Tests mit Playwright. Ein Browser spielt dabei Training, Weiter-Karte, Pfeiltasten, Kartenordner und Partien-Abgleich durch, jeweils am Computer und in Handygröße. Lichess wird dabei nachgestellt, es braucht also kein Konto und kein Internet. `npm run e2e:ui` zeigt die Abläufe in einem Fenster zum Zuschauen. Beim ersten Mal lädt `npx playwright install chromium` den Testbrowser.

Bei jedem Pull Request und jedem Stand von main prüft GitHub alles automatisch (Workflow „Prüfung“): Typen und Build, Logiktests und E2E-Tests.

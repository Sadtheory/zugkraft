<!--
  Trainingsansicht: fällige Lernkarten abfragen. Das Brett spielt die Linie vor,
  dann sucht man den eigenen Zug. FSRS plant die nächste Wiederholung.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { farbeText, mehrzahl, nameAnzeige, sprache, t } from '../sprache/sprache.svelte'
  import type Schachbrett from './Schachbrett.svelte'
  import KartenAustausch from './KartenAustausch.svelte'
  import { kartei } from '../lernen/kartei.svelte'
  import { Sitzung } from '../training/sitzung'
  import { frageText } from '../repertoire/karten'
  import { bibliotheksOrdner, type Ordner } from '../lernen/ordner'
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import { istNeu, istSchwer, SCHWER_AB_VERGESSEN } from '../srs/scheduler'
  import { heuteDran, NEU_PRO_TAG_WAHL, tagesplan } from '../srs/tagesplan'
  import type { Farbe, Lernkarte } from '../repertoire/typen'
  import Willkommen from './Willkommen.svelte'
  import { nurBeispiel } from '../lernen/beispiel'
  import { erinnerungNoetig, sicherung } from '../lernen/sicherung.svelte'
  import { exportieren } from '../lernen/austausch'
  import { SvelteSet } from 'svelte/reactivity'
  import Liniennetz from './Liniennetz.svelte'
  import { baueBaum, type Knoten } from '../repertoire/baum'

  /** Was die App während einer Runde direkt am Brett zeigt, damit man am Handy nicht scrollen muss */
  export interface BrettAnzeige {
    status: string
    art: 'neutral' | 'gut' | 'schlecht'
    /** kurzer Hinweis oben auf dem Brett nach einem falschen Zug */
    banner: string | null
    /** true, wenn das Banner einen neuen Zug ankündigt und keinen Fehler meldet */
    bannerNeu?: boolean
    /** Karte mitten auf dem Brett, die auf "Weiter" wartet */
    weiter: { titel: string; text?: string } | null
  }

  interface Props {
    brett: ReturnType<typeof Schachbrett> | null
    /** ist der Trainingsreiter gerade sichtbar? */
    aktiv: boolean
    /** true, solange eine Sitzung läuft, damit die App die freien Brettknöpfe sperrt */
    laeuft?: boolean
    /** legt das Beispiel an und startet es */
    beispielLaden: () => void
    /** führt unter dem Brett durch das Eingeben eigener Züge */
    eigeneZuege: () => void
    /** true, wenn die Begrüßung am Handy schon über dem Brett steht */
    begruessungOben: boolean
    /** öffnet im Repertoire-Reiter den Import einer Lichess-Studie */
    zumStudienImport: () => void
    /** Status, Fehlerhinweis und Weiter-Karte für die Anzeige am Brett */
    anzeige?: BrettAnzeige | null
  }

  let { brett, aktiv, laeuft = $bindable(false), beispielLaden, eigeneZuege, zumStudienImport, begruessungOben, anzeige = $bindable(null) }: Props = $props()

  // zeigen: eine neue Karte zeigt ihren Zug als Pfeil, man spielt ihn nach
  // gemerkt: der gezeigte Zug wurde nachgespielt, abgefragt wird er am Ende der Runde
  type Phase = 'uebersicht' | 'vorspielen' | 'zeigen' | 'gemerkt' | 'frage' | 'falsch' | 'richtig' | 'fertig'

  /** Ab so vielen Sekunden Bedenkzeit zählt eine richtige Antwort nur als "schwer" */
  const ZOEGERN_SEKUNDEN = 20

  let phase = $state<Phase>('uebersicht')
  let karte = $state.raw<Lernkarte | null>(null)
  // gesamt zählt Wiederholungen falsch beantworteter Karten mit, erledigt sind beantwortete Abfragen
  let stand = $state({ gesamt: 0, erledigt: 0, richtig: 0, falsch: 0, offen: 0, gezeigt: 0 })
  let hinweisGenutzt = $state(false)
  let korrektur = $state(false)
  let wartetAufWeiter = $state(false)
  /** falsch gespielte Züge der aktuellen Karte, sie erscheinen als rote Pfeile */
  let falscheZuege: string[] = []
  /** so viele Züge der Linie stehen gerade auf dem Brett, beim Zurückblättern weniger als alle */
  let ansicht = $state(0)
  let sitzung: Sitzung | null = null
  let startzeit = 0
  /** Name des Ordners, wenn gezielt geübt wird, sonst null für das normale Training */
  let vorbereitung = $state<string | null>(null)
  /** Hinweis, wenn man den Zug eines anderen Repertoires gespielt hat */
  let anderesRepertoire = $state<string | null>(null)

  /** Namen der Repertoires, in denen eine Karte steht */
  function repertoiresVon(k: Lernkarte): string {
    const namen = bibliothek.repertoires.filter((r) => r.kartenIds.includes(k.id)).map((r) => t(`„${r.name}“`, `“${nameAnzeige(r.name)}”`))
    return namen.join(', ')
  }
  /** Mehrere Repertoires einer Farbe: Dann sagt die Frage, aus welchem die Karte stammt */
  const herkunft = $derived(
    karte && bibliothek.repertoires.filter((r) => r.farbe === karte!.farbe).length > 1 ? repertoiresVon(karte) : '',
  )

  $effect(() => {
    laeuft = phase !== 'uebersicht' && phase !== 'fertig'
  })

  $effect(() => {
    if (!laeuft || !karte) {
      anzeige = null
      return
    }
    const san = karte.san
    const status =
      phase === 'vorspielen'
        ? t('Die Linie wird vorgespielt …', 'Playing the line …')
        : phase === 'zeigen'
          ? t(`Neuer Zug: Spiel ${san} nach.`, `New move: play ${san}.`)
          : phase === 'gemerkt'
            ? t(`Gemerkt: ${san}. Abgefragt wird er am Ende der Runde.`, `Noted: ${san}. You will be asked at the end of the round.`)
            : phase === 'frage' && korrektur
          ? t(`Spiele jetzt den richtigen Zug ${san}.`, `Now play the correct move ${san}.`)
          : phase === 'frage'
            ? t('Was spielst du hier? Zieh auf dem Brett.', 'What do you play here? Move on the board.')
            : phase === 'richtig'
              ? t(`Richtig! ${san}`, `Correct! ${san}`)
              : t(`Nicht ganz. Richtig ist ${san}.`, `Not quite. The answer is ${san}.`)
    anzeige = {
      status,
      art: phase === 'richtig' || phase === 'gemerkt' ? 'gut' : phase === 'falsch' || korrektur ? 'schlecht' : 'neutral',
      banner:
        phase === 'zeigen'
          ? t(`Neuer Zug: ${san}`, `New move: ${san}`)
          : phase === 'falsch'
          ? t(`Nicht ganz, richtig ist ${san}`, `Not quite, the answer is ${san}`)
          : phase === 'frage' && korrektur
            ? t(`Zieh jetzt ${san}`, `Now play ${san}`)
            : phase === 'frage' && anderesRepertoire
              ? t('Anderes Repertoire, versuch es noch einmal', 'Other repertoire, try again')
              : null,
      bannerNeu: phase === 'zeigen',
      weiter: wartetAufWeiter
        ? {
            titel: phase === 'gemerkt' ? t(`Neu: ${san}`, `New: ${san}`) : korrektur ? t(`Richtig ist ${san}`, `The answer is ${san}`) : t(`✓ Richtig: ${san}`, `✓ Correct: ${san}`),
            text: karte.kommentar,
          }
        : null,
    }
  })

  // Verlässt man den Reiter, endet die Sitzung. Bewertete Karten sind schon gespeichert.
  $effect(() => {
    if (!aktiv && laeuft) abbrechen()
  })

  /** Fortschritt der Runde. Das Zeigen einer neuen Karte zählt als eigener Schritt. */
  function standAktualisieren() {
    if (!sitzung) return
    const erledigt = sitzung.verlauf.length + sitzung.gezeigt
    stand = {
      gesamt: erledigt + sitzung.offen + sitzung.nochZuZeigen,
      erledigt,
      richtig: sitzung.richtig,
      falsch: sitzung.falsch,
      offen: sitzung.offen,
      gezeigt: sitzung.gezeigt,
    }
  }

  /** true, wenn vor dieser Runde noch keine Karte geübt war. Dann erklärt der Abschluss, wie es weitergeht. */
  let ersteRunde = $state(false)

  export async function starten() {
    if (!kartei.geladen) await kartei.laden()
    vorbereitung = null
    ersteRunde = kartei.karten.every(istNeu)
    // Was heute im gewählten Bereich dran ist, ohne Wahl alle gemischt. Neue Karten nur bis zum Tageslimit.
    sitzung = new Sitzung(faelligHier, kartei.jetzt, true)
    standAktualisieren()
    await naechste()
  }

  /**
   * Übt alle Karten eines Ordners, auch die noch nicht fälligen, etwa vor einer Partie
   * gegen einen bestimmten Gegner. Richtige Antworten ändern den Lernplan nicht,
   * damit Pauken die Abstände nicht künstlich verlängert. Fehler werden gespeichert,
   * die Karte kommt dann im normalen Training früher wieder.
   */
  async function ordnerUeben(ordner: Ordner) {
    if (!brett) return
    vorbereitung = ordner.name
    ersteRunde = false
    sitzung = new Sitzung(ordner.karten, kartei.jetzt, true)
    standAktualisieren()
    await naechste()
  }

  /** Übt alle schwierigen Karten im gewählten Bereich, wie einen Ordner */
  async function schwereUeben() {
    if (!brett) return
    vorbereitung = t('Schwierige Karten', 'Difficult cards')
    ersteRunde = false
    sitzung = new Sitzung(schwereHier, kartei.jetzt, true)
    standAktualisieren()
    await naechste()
  }

  /** Karten, die in der Runde falsch beantwortet wurden, mit den falsch gespielten Zügen */
  interface RundenFehler {
    karte: Lernkarte
    gespielt: string[]
  }
  let rundenFehler = $state<RundenFehler[]>([])

  /** Abgefragte Linien der Runde je Farbe, die falschen Züge darin. Farben ohne Fehler bleiben weg. */
  let rundenNetze = $state.raw<{ farbe: Farbe; wurzel: Knoten; fehler: Set<string> }[]>([])

  function netzeSammeln(): typeof rundenNetze {
    const karten = [...new Map((sitzung?.verlauf ?? []).map((a) => [a.karte.id, a.karte])).values()]
    return (['white', 'black'] as const)
      .map((farbe) => ({
        farbe,
        wurzel: baueBaum(karten, farbe),
        fehler: new Set(rundenFehler.filter((f) => f.karte.farbe === farbe).map((f) => [...f.karte.linie, f.karte.san].join(' '))),
      }))
      .filter((n) => n.fehler.size)
  }

  /** Ein falscher Halt zeigt die Frage mit der Lösung, jeder andere nur seine Stellung */
  function haltZeigen(pfad: string[], farbe: Farbe) {
    const f = rundenFehler.find((r) => r.karte.farbe === farbe && [...r.karte.linie, r.karte.san].join(' ') === pfad.join(' '))
    if (f) fehlerZeigen(f)
    else brett?.setzeLinie(pfad, farbe)
  }

  function fehlerSammeln(): RundenFehler[] {
    const nachKarte = new Map<string, RundenFehler>()
    for (const a of sitzung?.verlauf ?? []) {
      if (a.richtig) continue
      const f = nachKarte.get(a.karte.id) ?? { karte: a.karte, gespielt: [] }
      if (!f.gespielt.includes(a.gespielt)) f.gespielt.push(a.gespielt)
      nachKarte.set(a.karte.id, f)
    }
    return [...nachKarte.values()]
  }

  /** Legt die Stellung eines Fehlers aufs Brett, der richtige Zug als grüner Pfeil */
  function fehlerZeigen(f: RundenFehler) {
    brett?.setzeLinie(f.karte.linie, f.karte.farbe, [...f.karte.linie, f.karte.san])
    brett?.zeigePfeile([{ san: f.karte.san, farbe: 'green' }])
    // Am Handy liegt das Brett über der Liste
    document.querySelector('.mitte')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  async function naechste() {
    karte = sitzung?.aktuelle ?? null
    hinweisGenutzt = false
    korrektur = false
    anderesRepertoire = null
    falscheZuege = []
    wartetAufWeiter = false
    ansicht = 0
    if (!karte || !brett) {
      rundenFehler = fehlerSammeln()
      rundenNetze = netzeSammeln()
      phase = 'fertig'
      brett?.sperren(false)
      return
    }
    phase = 'vorspielen'
    // Setzt die Karte die Variante der vorigen fort, kommt nur der neue Zug dazu
    const fertig = await brett.spieleLinie(karte.linie, karte.farbe, true)
    if (!fertig) return
    zurFrage()
  }

  function zurFrage() {
    if (!karte) return
    ansicht = karte.linie.length
    startzeit = Date.now()
    // Eine neue Karte zeigt erst ihren Zug als grünen Pfeil, statt ihn abzufragen
    if (sitzung?.zeigen) {
      phase = 'zeigen'
      zugZeigen()
    } else phase = 'frage'
  }

  /** Grüner Pfeil für den Zug einer neuen Karte */
  function zugZeigen() {
    if (karte) brett?.zeigePfeile([{ san: karte.san, farbe: 'green' }])
  }

  /**
   * Pfeiltasten im Training. Links blättert in der Linie der Karte zurück, rechts wieder
   * vor bis zur Frage. Nur dort nimmt das Brett einen Zug an, die Antwort bleibt verborgen.
   * Rechts überspringt außerdem das Vorspielen und ersetzt den Knopf "Weiter".
   * Gibt zurück, ob die Taste etwas bewirkt hat.
   */
  export function taste(key: string): boolean {
    if (!karte || !brett) return false
    if ((key === 'ArrowRight' || key === 'Enter' || key === ' ') && wartetAufWeiter) {
      weiter()
      return true
    }
    if (key === 'ArrowRight' && phase === 'vorspielen') {
      // Das Vorspielen abbrechen und die Stellung gleich aufstellen
      brett.setzeLinie(karte.linie, karte.farbe)
      zurFrage()
      return true
    }
    if (phase === 'frage' && (key === 'h' || key === 'H')) {
      hinweis()
      return true
    }
    if (phase !== 'frage' || (key !== 'ArrowLeft' && key !== 'ArrowRight')) return false
    const ziel = key === 'ArrowLeft' ? Math.max(0, ansicht - 1) : Math.min(karte.linie.length, ansicht + 1)
    if (ziel === ansicht) return true
    // Einen falschen Zug nimmt schon das Aufstellen der Linie zurück, nicht noch einmal der Timer
    clearTimeout(warteTimer)
    ansicht = ziel
    brett.setzeLinie(karte.linie.slice(0, ziel))
    const anDerFrage = ziel === karte.linie.length
    brett.sperren(!anDerFrage)
    // Zurück an der Frage: einen schon gezeigten Pfeil wieder einblenden
    // Nach einem Fehler die Pfeile, nach einem Hinweis das Zielfeld
    if (anDerFrage && korrektur) richtigenZugZeigen()
    else if (anDerFrage && hinweisGenutzt) zielfeldZeigen()
    return true
  }

  /** Grüner Pfeil für den richtigen Zug, rote Pfeile für die falschen Versuche */
  function richtigenZugZeigen() {
    if (!karte) return
    const falsch = falscheZuege.filter((z) => z !== karte!.san).map((san) => ({ san, farbe: 'red' as const }))
    brett?.zeigePfeile([...falsch, { san: karte.san, farbe: 'green' }])
  }

  let warteTimer: ReturnType<typeof setTimeout> | undefined
  /** Nächster Schritt der Runde nach einer kurzen Pause. „Beenden“ bricht ihn ab. */
  function verzoegert(schritt: () => void, ms: number) {
    clearTimeout(warteTimer)
    warteTimer = setTimeout(schritt, ms)
  }

  /** Karten mit Kommentar warten auf "Weiter", damit man die Erklärung lesen kann */
  function weiterNachRichtig(ms: number) {
    if (karte?.kommentar) wartetAufWeiter = true
    else verzoegert(naechste, ms)
  }

  /** Weiter nach einer Karte mit Erklärung, auch per Klick auf die Karte am Brett */
  export function weiter() {
    wartetAufWeiter = false
    void naechste()
  }

  /** Wird von der App nach jedem Zug des Nutzers aufgerufen */
  export function zugGespielt(san: string) {
    if (phase === 'zeigen') return gezeigtenZugPruefen(san)
    if (phase !== 'frage' || !karte || !sitzung || !brett) return
    const richtig = san === karte.san
    anderesRepertoire = null

    // Der Zug eines anderen Repertoires in derselben Stellung ist kein Fehler. Er wird
    // zurückgenommen, die Frage bleibt offen und nichts wird bewertet.
    const fremd = richtig
      ? undefined
      : kartei.karten.find((k) => k.farbe === karte!.farbe && k.stellung === karte!.stellung && k.san === san)
    if (fremd && !korrektur) {
      anderesRepertoire = t(
        `${san} spielst du in ${repertoiresVon(fremd) || 'einem anderen Repertoire'}. Gefragt ist der Zug aus ${repertoiresVon(karte) || 'diesem Repertoire'}.`,
        `You play ${san} in ${repertoiresVon(fremd) || 'another repertoire'}. The question asks for the move from ${repertoiresVon(karte) || 'this repertoire'}.`,
      )
      brett.sperren(true)
      verzoegert(() => {
        brett?.zurueck()
        brett?.sperren(false)
      }, 600)
      return
    }
    if (!richtig && !falscheZuege.includes(san)) falscheZuege.push(san)

    // Nach einem Fehler muss man den richtigen Zug noch einmal selbst spielen, ohne neue Bewertung
    if (korrektur) {
      brett.sperren(true)
      if (richtig) {
        phase = 'richtig'
        weiterNachRichtig(700)
      } else {
        verzoegert(() => {
          brett?.zurueck()
          richtigenZugZeigen()
          brett?.sperren(false)
        }, 600)
      }
      return
    }

    const gezoegert = hinweisGenutzt || Date.now() - startzeit > ZOEGERN_SEKUNDEN * 1000
    const bewertet = sitzung.antworte(san, gezoegert, kartei.karten.find((k) => k.id === karte!.id))
    // Beim gezielten Üben zählen nur Fehler für den Lernplan
    if (bewertet && (!vorbereitung || !richtig)) void kartei.aktualisieren(bewertet)
    standAktualisieren()
    brett.sperren(true)

    if (richtig) {
      phase = 'richtig'
      weiterNachRichtig(900)
    } else {
      phase = 'falsch'
      korrektur = true
      verzoegert(() => {
        brett?.zurueck()
        richtigenZugZeigen()
        brett?.sperren(false)
        phase = 'frage'
      }, 900)
    }
  }

  /**
   * Nachspielen bei einer neuen Karte. Der richtige Zug wird nicht bewertet, die Karte
   * kommt ans Ende der Runde und wird dort abgefragt. Ein anderer Zug wird zurückgenommen.
   */
  function gezeigtenZugPruefen(san: string) {
    if (!karte || !sitzung || !brett) return
    brett.sperren(true)
    if (san === karte.san) {
      sitzung.vorstellen()
      standAktualisieren()
      phase = 'gemerkt'
      weiterNachRichtig(1200)
      return
    }
    const fremd = kartei.karten.find((k) => k.farbe === karte!.farbe && k.stellung === karte!.stellung && k.san === san)
    anderesRepertoire = fremd
      ? t(
          `${san} spielst du in ${repertoiresVon(fremd) || 'einem anderen Repertoire'}. Hier lernst du den Zug aus ${repertoiresVon(karte) || 'diesem Repertoire'}.`,
          `You play ${san} in ${repertoiresVon(fremd) || 'another repertoire'}. Here you learn the move from ${repertoiresVon(karte) || 'this repertoire'}.`,
        )
      : null
    verzoegert(() => {
      brett?.zurueck()
      zugZeigen()
      brett?.sperren(false)
    }, 600)
  }

  /** Der Hinweis verrät nicht den Zug, er markiert nur, wo die Figur landen soll */
  function hinweis() {
    if (phase !== 'frage' || hinweisGenutzt || korrektur) return
    hinweisGenutzt = true
    zielfeldZeigen()
  }

  function zielfeldZeigen() {
    if (karte) brett?.zeigeZielfelder(karte.san)
  }

  function abbrechen() {
    clearTimeout(warteTimer)
    brett?.abbrechen()
    phase = 'uebersicht'
    karte = null
    sitzung = null
  }

  function faelligText(k: Lernkarte): string {
    const ms = new Date(k.fsrs.due).getTime() - kartei.jetzt.getTime()
    if (ms <= 0) return istNeu(k) ? t('neu', 'new') : t('fällig', 'due')
    const minuten = Math.round(ms / 60_000)
    if (minuten < 60) return t(`in ${minuten} Min.`, `in ${minuten} min`)
    const stunden = Math.round(minuten / 60)
    if (stunden < 24) return t(`in ${stunden} Std.`, `in ${stunden} h`)
    const tage = Math.round(stunden / 24)
    return tage === 1 ? t('morgen', 'tomorrow') : t(`in ${tage} Tagen`, `in ${tage} days`)
  }

  // Ordner ohne Karten, etwa ein leerer Ordner "Schwarz", haben hier nichts zu üben
  const ordner = $derived(bibliotheksOrdner(bibliothek.mappen, bibliothek.repertoires, kartei.karten).filter((o) => o.karten.length))

  // ----- Trainingsbereich: alles gemischt oder nur ein Ordner, Repertoire oder Kapitel -----
  const BEREICH_SCHLUESSEL = 'zugkraft-trainingsbereich'
  function gespeicherterBereich(): string {
    try {
      return localStorage.getItem(BEREICH_SCHLUESSEL) ?? 'alle'
    } catch {
      return 'alle'
    }
  }
  let bereich = $state(gespeicherterBereich())
  $effect(() => {
    try {
      localStorage.setItem(BEREICH_SCHLUESSEL, bereich)
    } catch {
      // ohne localStorage gilt die Wahl bis zum Neuladen
    }
  })
  /** Ordner, Repertoires und Kapitel als flache Liste für die Auswahl */
  const bereiche = $derived.by(() => {
    const liste: { schluessel: string; name: string; tiefe: number; karten: Lernkarte[] }[] = []
    const sammeln = (o: Ordner, tiefe: number) => {
      if (o.ebene !== 'mappe' && o.ebene !== 'repertoire' && o.ebene !== 'kapitel') return
      liste.push({ schluessel: o.schluessel, name: o.name, tiefe, karten: o.karten })
      o.unterordner.forEach((u) => sammeln(u, tiefe + 1))
    }
    ordner.forEach((o) => sammeln(o, 0))
    return liste
  })
  /** Der gewählte Bereich, null für alle Karten. Gibt es ihn nicht mehr, gilt wieder "alle". */
  const gewaehlt = $derived(bereiche.find((b) => b.schluessel === bereich) ?? null)
  const bereichKarten = $derived(gewaehlt ? gewaehlt.karten : kartei.karten)
  /** Karten im gewählten Bereich, die man schon mehrmals vergessen hat */
  const schwereHier = $derived(bereichKarten.filter(istSchwer))
  /** Wiederholungen und neue Karten für heute im gewählten Bereich */
  const planHier = $derived(gewaehlt ? tagesplan(gewaehlt.karten, kartei.jetzt, kartei.neuFrei) : kartei.plan)
  const faelligHier = $derived(heuteDran(planHier))
  /** Wie viele Karten heute in einer Gruppe drankommen, neue nur bis zum Tageslimit */
  const heuteIn = (karten: Lernkarte[]) => heuteDran(tagesplan(karten, kartei.jetzt, kartei.neuFrei)).length
  const istFaellig = (k: Lernkarte) => new Date(k.fsrs.due) <= kartei.jetzt
  /** fällige Wiederholung, also schon geübt und wieder dran */
  const istWiederholung = (k: Lernkarte) => !istNeu(k) && istFaellig(k)
  /** Erinnerung an eine Sicherungsdatei, damit der Lernstand nicht mit dem Browser verloren geht */
  const sicherungZeigen = $derived(erinnerungNoetig(kartei.karten.length, sicherung.letzte, sicherung.spaeter, kartei.jetzt.getTime()))

  function jetztSichern() {
    exportieren(kartei.karten, { mappen: bibliothek.mappen, repertoires: bibliothek.repertoires })
    sicherung.gesichert()
  }

  const limitText = (n: number) => (n === 0 ? t('ohne Limit', 'no limit') : t(`${n} pro Tag`, `${n} per day`))

  const sortiert = $derived(
    [...kartei.karten].sort((a, b) => new Date(a.fsrs.due).getTime() - new Date(b.fsrs.due).getTime()),
  )
  const naechsteFaelligkeit = $derived(
    sortiert.find((k) => new Date(k.fsrs.due) > kartei.jetzt),
  )

  /** Wann im gewählten Bereich wieder etwas drankommt, für den leeren Startknopf */
  const naechsteHier = $derived.by(() => {
    if (faelligHier.length || !bereichKarten.length) return null
    // Warten neue Karten nur auf das Tageslimit, geht es morgen weiter
    if (planHier.wartend) return t('Morgen kommen neue Karten dazu.', 'New cards arrive tomorrow.')
    let erste: Lernkarte | null = null
    for (const k of bereichKarten) if (!erste || new Date(k.fsrs.due) < new Date(erste.fsrs.due)) erste = k
    return erste ? t(`Die nächste Wiederholung ist ${faelligText(erste)} fällig.`, `The next review is due ${faelligText(erste)}.`) : null
  })

  /** Die Linien, die heute drankommen, je Farbe ein Netz */
  const heuteNetze = $derived(
    (['white', 'black'] as const).map((farbe) => ({ farbe, wurzel: baueBaum(faelligHier, farbe) })).filter((n) => n.wurzel.kinder.length),
  )

  /** Einmal aufgeklappte Ordner. Erst dann entsteht ihr Inhalt, sonst baut der Browser Tausende unsichtbare Zeilen. */
  const aufgeklappt = new SvelteSet<string>()

  const repName = (id: string | undefined) => bibliothek.repertoires.find((r) => r.id === id)?.name ?? ''

  /** Entfernt eine Karte. Im Repertoire nur dort, die Karte bleibt in anderen Repertoires erhalten. */
  function entfernen(k: Lernkarte, repertoireId?: string) {
    const text = t(`Lernkarte "${frageText(k)} → ${k.san}"`, `Card "${frageText(k)} → ${k.san}"`)
    const verloren = t('Ihr Lernstand geht dabei verloren.', 'Its progress will be lost.')
    if (!repertoireId) {
      if (confirm(t(`${text} entfernen? ${verloren}`, `Remove ${text}? ${verloren}`))) void kartei.entfernen(k.id)
      return
    }
    const bleibt = !bibliothek.nurHier(repertoireId, [k.id]).length
    const folge = bleibt ? t('In einem anderen Repertoire bleibt sie samt Lernstand.', 'It stays in another repertoire with its progress.') : verloren
    const rep = repName(repertoireId)
    if (confirm(t(`${text} aus „${rep}“ entfernen? ${folge}`, `Remove ${text} from “${nameAnzeige(rep)}”? ${folge}`))) void bibliothek.herausnehmen(repertoireId, [k.id])
  }

  /** Was beim Löschen einer Gruppe weg ist, in Worten */
  function gruppenText(o: Ordner, anzahlReps: number): string {
    if (o.ebene === 'mappe') {
      const reps = anzahlReps === 1 ? t('einem Repertoire', 'one repertoire') : `${anzahlReps} ${t('Repertoires', 'repertoires')}`
      const name = nameAnzeige(o.name)
      // Die festen Ordner "Weiß" und "Schwarz" bleiben stehen, nur ihr Inhalt geht
      return bibliothek.mappen.find((m) => m.id === o.mappeId)?.farbe
        ? t(`Alles im Ordner „${name}“ mit ${reps}`, `Everything in folder “${name}” with ${reps}`)
        : t(`Ordner „${name}“ mit ${reps}`, `Folder “${name}” with ${reps}`)
    }
    const rep = nameAnzeige(repName(o.repertoireId))
    if (o.ebene === 'repertoire') return t(`Repertoire „${nameAnzeige(o.name)}“`, `Repertoire “${nameAnzeige(o.name)}”`)
    if (o.ebene === 'kapitel')
      return o.kapitelId
        ? t(`Kapitel „${o.name}“ aus „${rep}“`, `Chapter “${o.name}” from “${rep}”`)
        : t(`Alle Karten ohne Kapitel aus „${rep}“`, `All cards without a chapter from “${rep}”`)
    return t(`„${o.name}“ aus „${rep}“`, `“${o.name}” from “${rep}”`)
  }

  /**
   * Löscht einen Ordner, ein Repertoire, ein Kapitel, eine Eröffnung oder eine Variante.
   * Karten, die auch in einem anderen Repertoire stehen, bleiben dort samt Lernstand.
   */
  function gruppeLoeschen(o: Ordner) {
    const repIds = o.ebene === 'mappe' ? bibliothek.repertoires.filter((r) => r.mappeId === o.mappeId).map((r) => r.id) : [o.repertoireId ?? '']
    const ids = o.karten.map((k) => k.id)
    const weg = bibliothek.nurIn(repIds, ids).length
    const bleiben = ids.length - weg
    const folgen = [
      weg
        ? t(`${weg} ${weg === 1 ? 'Karte verschwindet' : 'Karten verschwinden'} samt Lernstand.`, `${weg} ${weg === 1 ? 'card disappears' : 'cards disappear'} with their progress.`)
        : t('Keine Karte verschwindet ganz.', 'No card disappears completely.'),
      bleiben
        ? t(
            `${bleiben} ${bleiben === 1 ? 'Karte bleibt, weil sie' : 'Karten bleiben, weil sie'} auch in einem anderen Repertoire ${bleiben === 1 ? 'steht' : 'stehen'}.`,
            `${bleiben} ${bleiben === 1 ? 'card stays because it is' : 'cards stay because they are'} also in another repertoire.`,
          )
        : '',
    ]
    const gruppe = gruppenText(o, repIds.length)
    if (!confirm(t(`${gruppe} löschen?\n\n${folgen.join(' ').trim()}`, `Delete ${gruppe}?\n\n${folgen.join(' ').trim()}`))) return
    if (o.ebene === 'mappe' && o.mappeId) void bibliothek.ordnerMitInhaltLoeschen(o.mappeId)
    else if (!o.repertoireId) return
    else if (o.ebene === 'repertoire') void bibliothek.loeschen(o.repertoireId)
    else if (o.ebene === 'kapitel') void bibliothek.kapitelMitKartenLoeschen(o.repertoireId, o.kapitelId ?? '', ids)
    else void bibliothek.herausnehmen(o.repertoireId, ids)
  }
</script>

<section>
  {#if phase === 'uebersicht' || phase === 'fertig'}
    {#if phase === 'fertig'}
      <div class="ergebnis">
        <div class="symbol">✓</div>
        <h2>{vorbereitung ? t(`${nameAnzeige(vorbereitung)} geübt`, `${nameAnzeige(vorbereitung)} practiced`) : t('Runde geschafft', 'Round complete')}</h2>
        <p>
          {#if sprache.aktuell === 'en'}
            {stand.richtig} of {stand.richtig + stand.falsch} {stand.richtig + stand.falsch === 1 ? 'answer was' : 'answers were'} correct.
            {#if stand.gezeigt}{stand.gezeigt} {stand.gezeigt === 1 ? 'new move' : 'new moves'} learned.{/if}
            {#if naechsteFaelligkeit}The next card is due {faelligText(naechsteFaelligkeit)}.{/if}
          {:else}
            {stand.richtig} von {stand.richtig + stand.falsch}
            {stand.richtig + stand.falsch === 1 ? 'Antwort war' : 'Antworten waren'} richtig.
            {#if stand.gezeigt}{stand.gezeigt} {stand.gezeigt === 1 ? 'neuer Zug' : 'neue Züge'} gelernt.{/if}
            {#if naechsteFaelligkeit}Die nächste Karte ist {faelligText(naechsteFaelligkeit)} fällig.{/if}
          {/if}
        </p>
        {#if rundenFehler.length}
          <div class="rundenfehler">
            <h3>{t('Das hattest du falsch', 'What you got wrong')}</h3>
            {#each rundenNetze as n (n.farbe)}
              {#if rundenNetze.length > 1}<p class="netzfarbe">{t(`Mit ${farbeText(n.farbe)}`, `As ${farbeText(n.farbe)}`)}</p>{/if}
              <Liniennetz wurzel={n.wurzel} jetzt={kartei.jetzt} fehler={n.fehler} waehlen={(pfad) => haltZeigen(pfad, n.farbe)} />
            {/each}
            <ul>
              {#each rundenFehler as f (f.karte.id)}
                <li>
                  <button type="button" onclick={() => fehlerZeigen(f)} title={t('Stellung auf dem Brett zeigen', 'Show the position on the board')}>
                    <span class="linie">{frageText(f.karte)}</span>
                    <span class="richtig">{f.karte.san}</span>
                    <span class="gespielt">{t('statt', 'not')} {f.gespielt.join(', ')}</span>
                  </button>
                </li>
              {/each}
            </ul>
            <p>{t('Ein Klick legt die Stellung aufs Brett. Diese Karten kommen bald wieder dran.', 'Click to put the position on the board. These cards come back soon.')}</p>
          </div>
        {/if}
        {#if ersteRunde}
          <div class="weitergehts">
            <h3>{t('So geht es weiter', 'What happens next')}</h3>
            <p>{t('Zugkraft fragt diese Züge wieder ab, erst bald, dann in immer größeren Abständen. Sind welche dran, steht ihre Zahl oben am Reiter „Training“.', 'Zugkraft will ask for these moves again, first soon, then at growing intervals. When some are due, their number appears on the “Training” tab.')}</p>
            {#if nurBeispiel()}
              <p>{t('Bereit für deine eigene Eröffnung? Das Beispiel löschst du mit × unter „Deine Karten“.', 'Ready for your own opening? Remove the example with × under “Your cards”.')}</p>
              <div class="knoepfe">
                <button type="button" class="primaer" onclick={() => ((phase = 'uebersicht'), eigeneZuege())}>{t('Eigene Züge eingeben', 'Enter your own moves')}</button>
                <button type="button" onclick={() => ((phase = 'uebersicht'), zumStudienImport())}>{t('Lichess-Studie importieren', 'Import a Lichess study')}</button>
              </div>
            {/if}
          </div>
        {/if}
        <button type="button" onclick={() => (phase = 'uebersicht')}>{t('Zur Übersicht', 'Back to overview')}</button>
      </div>
    {/if}

    {#if sicherungZeigen}
      <div class="sicherung" role="note">
        <p>
          <strong>{t(`Sichere deine ${kartei.karten.length} Karten`, `Back up your ${kartei.karten.length} cards`)}</strong>
          {t(
            'Sie liegen nur in diesem Browser. Mit einer Sicherungsdatei geht dein Lernstand nicht verloren, auch wenn der Browser seine Daten löscht.',
            'They are stored only in this browser. With a backup file your progress is safe, even if the browser deletes its data.',
          )}
        </p>
        <div class="knoepfe">
          <button type="button" class="primaer" onclick={jetztSichern}>↓ {t('Jetzt sichern', 'Back up now')}</button>
          <button type="button" onclick={() => sicherung.verschieben()}>{t('Später', 'Later')}</button>
        </div>
      </div>
    {/if}

    {#if kartei.karten.length}
    {#if bereiche.length > 1}
      <label class="bereich">
        <span>{t('Trainieren', 'Train')}</span>
        <select bind:value={bereich}>
          <option value="alle">{t('Alle Repertoires gemischt', 'All repertoires mixed')}</option>
          {#each bereiche as b (b.schluessel)}
            <option value={b.schluessel}>{'\u00a0\u00a0\u00a0'.repeat(b.tiefe)}{nameAnzeige(b.name)} ({heuteIn(b.karten)} {t('heute', 'today')})</option>
          {/each}
        </select>
      </label>
    {/if}

    <div class="kacheln">
      <div class="kachel" title={t('Schon geübte Karten, die heute wiederholt werden', 'Cards you already practiced that are due today')}>
        <div class="wert akzent">{planHier.wiederholungen.length}</div>
        <div class="label">{t('Wiederholen', 'Review')}</div>
      </div>
      <div class="kachel" title={t('Neue Karten, die heute dazukommen', 'New cards added today')}>
        <div class="wert neu">{planHier.neue.length}</div>
        <div class="label">{t('Neu heute', 'New today')}</div>
      </div>
      <div class="kachel">
        <div class="wert">{bereichKarten.length}</div>
        <div class="label">{t('Karten', 'Cards')}</div>
      </div>
    </div>

    {#if faelligHier.length}
      <button type="button" class="primaer gross" disabled={!brett} onclick={starten}>{t('Training starten', 'Start training')} ({faelligHier.length})</button>
    {:else}
      <!-- Kein Knopf, wenn es nichts zu tun gibt: Ein grauer Kasten sagt, wann es weitergeht -->
      <div class="nichtsfaellig" role="status">
        <strong>{gewaehlt ? t(`In „${gewaehlt.name}“ ist gerade nichts fällig`, `Nothing due in “${nameAnzeige(gewaehlt.name)}” right now`) : t('Gerade nichts fällig', 'Nothing due right now')}</strong>
        {#if naechsteHier}<span>{naechsteHier}</span>{/if}
      </div>
    {/if}
    <div class="tageslimit">
      <label>
        <span>{t('Neue Karten', 'New cards')}</span>
        <select value={kartei.neuProTag} onchange={(e) => kartei.limitSetzen(Number(e.currentTarget.value))}>
          {#each NEU_PRO_TAG_WAHL as n (n)}<option value={n}>{limitText(n)}</option>{/each}
        </select>
      </label>
      <span class="limithilfe">
        {#if kartei.neuHeute}{t(`Heute ${kartei.neuHeute} neu gelernt.`, `${kartei.neuHeute} new learned today.`)}{/if}
        {#if planHier.wartend}{t(
            `${planHier.wartend} weitere neue ${planHier.wartend === 1 ? 'Karte wartet' : 'Karten warten'} auf die nächsten Tage.`,
            `${planHier.wartend} more new ${planHier.wartend === 1 ? 'card waits' : 'cards wait'} for the next days.`,
          )}{/if}
      </span>
    </div>

    {#if heuteNetze.length && phase === 'uebersicht'}
      <div class="heute">
        <h3>{t('Heute dran', 'Due today')}</h3>
        {#each heuteNetze as n (n.farbe)}
          {#if heuteNetze.length > 1}<p class="netzfarbe">{t(`Mit ${farbeText(n.farbe)}`, `As ${farbeText(n.farbe)}`)}</p>{/if}
          <Liniennetz wurzel={n.wurzel} jetzt={kartei.jetzt} geheim waehlen={(pfad) => brett?.setzeLinie(pfad, n.farbe)} />
        {/each}
        <p class="bereichhilfe">{t('Die gefüllten Halte fragt Zugkraft heute ab. Ein Klick stellt die Frage aufs Brett.', 'Zugkraft asks for the filled stops today. Click one to put the question on the board.')}</p>
      </div>
    {/if}

    {#if schwereHier.length}
      <div class="schwierige">
        <span>
          <strong>⚑ {mehrzahl(schwereHier.length, 'schwierige Karte', 'schwierige Karten', 'difficult card', 'difficult cards')}</strong>
          {t(`Diese Züge hast du schon mindestens ${SCHWER_AB_VERGESSEN}-mal vergessen.`, `You have forgotten these moves at least ${SCHWER_AB_VERGESSEN} times.`)}
        </span>
        <button type="button" disabled={!brett} onclick={schwereUeben}>▶ {t('Üben', 'Practice')}</button>
      </div>
    {/if}

    {#if gewaehlt}
      <p class="bereichhilfe">
        {t(`Nur Karten aus „${gewaehlt.name}“.`, `Only cards from “${nameAnzeige(gewaehlt.name)}”.`)}
        {#if kartei.faellig.length > faelligHier.length}{t(`Insgesamt sind ${kartei.faellig.length} fällig.`, `${kartei.faellig.length} are due in total.`)}{/if}
        <button type="button" class="link" onclick={() => (bereich = 'alle')}>{t('Alle gemischt trainieren', 'Train all mixed')}</button>
      </p>
    {:else if bereiche.length > 1}
      <p class="bereichhilfe">{t('Zugkraft mischt die Karten aller Repertoires und spielt zusammenhängende Linien nacheinander.', 'Zugkraft mixes the cards of all repertoires and plays connected lines one after another.')}</p>
    {/if}

      <h3>{t('Deine Karten', 'Your cards')}</h3>
      <p class="ordnerhilfe">{t('Mit ▶ übst du alle Karten eines Ordners, Repertoires oder Kapitels, auch die noch nicht fälligen. So bereitest du dich gezielt auf einen Gegner vor. Mit × löschst du eine ganze Gruppe samt Karten, Zugkraft fragt vorher nach. ⚑ markiert Züge, die du oft vergisst.', 'With ▶ you practice all cards of a folder, repertoire or chapter, including those not yet due. This way you prepare for a specific opponent. With × you delete a whole group with its cards, Zugkraft asks first. ⚑ marks moves you often forget.')}</p>
      {#snippet ordnerAnzeigen(o: Ordner, oben = false, imOrdner = false)}
        {@const faellige = o.karten.filter(istWiederholung).length}
        {@const neue = o.karten.filter(istNeu).length}
        {@const schwere = o.karten.filter(istSchwer).length}
        {@const offen = o.ebene === 'mappe' || oben || imOrdner}
        <details class="ordner {o.ebene}" class:oben open={offen} ontoggle={(e) => e.currentTarget.open && aufgeklappt.add(o.schluessel)}>
          <summary>
            {#if o.ebene === 'mappe'}<span class="mappensymbol" aria-hidden="true">▤</span>{/if}
            {#if o.ebene === 'repertoire'}<span class="farbpunkt" class:schwarz={o.farbe === 'black'}></span>{/if}
            <span class="ordnername">{nameAnzeige(o.name)}</span>
            <span class="anzahl">{o.karten.length}{#if faellige}{' · '}<span class="jetzt">{faellige} {t('fällig', 'due')}</span>{/if}{#if neue}{' · '}<span class="neu">{neue} {t('neu', 'new')}</span>{/if}{#if schwere}{' · '}<span class="schwer">⚑ {schwere}</span>{/if}</span>
            <button
              type="button"
              class="ueben"
              title={t(`Alle ${o.karten.length} Karten aus ${o.name} üben`, `Practice all ${o.karten.length} cards from ${nameAnzeige(o.name)}`)}
              disabled={!brett}
              onclick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                void ordnerUeben(o)
              }}>▶ {t('Üben', 'Practice')}</button
            >
            <button
              type="button"
              class="entfernen"
              aria-label={t(`${o.name} löschen`, `Delete ${nameAnzeige(o.name)}`)}
              title={t(`${o.name} samt Karten löschen`, `Delete ${nameAnzeige(o.name)} with its cards`)}
              onclick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                gruppeLoeschen(o)
              }}>×</button
            >
          </summary>
          {#if !offen && !aufgeklappt.has(o.schluessel)}
            <!-- noch nie geöffnet -->
          {:else if o.unterordner.length}
            {#each o.unterordner as u (u.schluessel)}
              {@render ordnerAnzeigen(u, false, o.ebene === 'mappe')}
            {/each}
          {:else}
            <ul class="kartenliste">
              {#each o.karten as k (k.id)}
                <li>
                  <span class="linie">
                    {frageText(k)}
                    {#if istSchwer(k)}<span
                        class="schwer"
                        title={t(`${k.fsrs.lapses}-mal vergessen`, `forgotten ${k.fsrs.lapses} times`)}
                        aria-label={t(`schwierig, ${k.fsrs.lapses}-mal vergessen`, `difficult, forgotten ${k.fsrs.lapses} times`)}>⚑ {k.fsrs.lapses}×</span
                      >{/if}
                  </span>
                  <span class="faellig" class:jetzt={istFaellig(k)}>{faelligText(k)}</span>
                  <button type="button" class="entfernen" title={t('Karte entfernen', 'Remove card')} aria-label={t(`Karte ${frageText(k)} → ${k.san} entfernen`, `Remove card ${frageText(k)} → ${k.san}`)} onclick={() => entfernen(k, o.repertoireId)}>×</button>
                </li>
              {/each}
            </ul>
          {/if}
        </details>
      {/snippet}
      {#each ordner as o (o.schluessel)}
        {@render ordnerAnzeigen(o, true)}
      {/each}
    {:else if kartei.geladen}
      <!-- Neue Nutzer sehen statt Nullen und leerer Listen nur, wie es losgeht -->
      <div class:oben={begruessungOben}>
        <div class="begruessung"><Willkommen beispiel={beispielLaden} studie={zumStudienImport} eigene={eigeneZuege} /></div>
        <p class="spaeter">{t('Hier übst du, sobald du die ersten Züge hast. Wähle dafür oben einen der drei Wege.', 'You practice here once you have your first moves. Choose one of the three ways above.')}</p>
      </div>
    {/if}

    {#if kartei.geladen}<KartenAustausch knapp={!kartei.karten.length} />{/if}
  {:else if karte}
    <div class="fortschritt">
      <span>{Math.min(stand.erledigt + (phase === 'frage' || phase === 'vorspielen' || phase === 'zeigen' ? 1 : 0), stand.gesamt)} / {stand.gesamt}</span>
      <div class="leiste"><div style:width="{(100 * stand.erledigt) / Math.max(stand.gesamt, 1)}%"></div></div>
      <span class="zaehler"><span class="gut">{stand.richtig}</span> · <span class="schlecht">{stand.falsch}</span></span>
    </div>

    <div class="frage">
      {#if vorbereitung}<div class="vorbereitung">{t('Gezielt üben', 'Targeted practice')}: {nameAnzeige(vorbereitung)}</div>{/if}
      <div class="farbe">{t('Du spielst', 'You play')} <strong>{farbeText(karte.farbe)}</strong></div>
      {#if karte.eroeffnung}<div class="eroeffnung">{karte.eroeffnung}</div>{/if}
      {#if herkunft}<div class="herkunft">{t('aus', 'from')} {herkunft}</div>{/if}
      <div class="linie gross">{frageText(karte)}</div>
      {#if phase === 'zeigen'}
        <p class="neuhinweis"><strong>{t('Neuer Zug.', 'New move.')}</strong> {t('Spiel den grünen Pfeil auf dem Brett nach. Abgefragt wird er am Ende der Runde.', 'Play the green arrow on the board. You will be asked at the end of the round.')}</p>
      {/if}
    </div>
    {#if anderesRepertoire}<p class="anderes">{anderesRepertoire}</p>{/if}

    <!-- Status, Erklärung und "Weiter" zeigt die App direkt am Brett -->
    {#if karte.kommentar && phase === 'frage' && korrektur}
      <blockquote class="kommentar">
        <span class="kommentar-titel">{t('Erklärung zu', 'Explanation for')} {karte.san}</span>
        {karte.kommentar}
      </blockquote>
    {/if}

    <div class="aktionen">
      <button type="button" onclick={hinweis} disabled={phase !== 'frage' || hinweisGenutzt || korrektur} title={t('Markiert das Feld, auf dem deine Figur landen soll (Taste H)', 'Marks the square your piece should go to (key H)')}>{t('Hinweis (H)', 'Hint (H)')}</button>
      <button type="button" onclick={abbrechen}>{t('Beenden', 'Stop')}</button>
    </div>
    <p class="hinweistext">{t(
        `Der Hinweis markiert grün, wo deine Figur landen soll, bei einer Rochade die Felder von König und Turm. Mit Hinweis oder nach mehr als ${ZOEGERN_SEKUNDEN} Sekunden zählt eine richtige Antwort als schwer. Die Karte kommt dann früher wieder.`,
        `The hint marks in green where your piece should go, for castling the king and rook squares. With a hint or after more than ${ZOEGERN_SEKUNDEN} seconds a correct answer counts as hard. The card then comes back sooner.`,
      )}</p>
  {/if}
</section>

<style>
  .heute {
    margin: 1rem 0;
  }
  .netzfarbe {
    margin: 0.4rem 0 0;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .kommentar {
    margin: 0.8rem 0 0;
    padding: 0.7rem 0.9rem;
    border-left: 3px solid var(--akzent);
    background: var(--flaeche-hoch);
    border-radius: 0 var(--radius-klein) var(--radius-klein) 0;
    font-size: var(--schrift-text);
    line-height: 1.45;
  }
  .kommentar-titel {
    display: block;
    font-size: var(--schrift-klein);
    color: var(--text-leise);
    margin-bottom: 0.25rem;
  }
  h2 {
    margin: 0.3rem 0;
    font-size: 1.15rem;
  }
  h3 {
    font-size: var(--schrift-klein);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
    margin: 1.5rem 0 0.6rem;
  }
  .kacheln {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
    margin-bottom: 0.8rem;
  }
  .kachel {
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    padding: 0.7rem 0.8rem;
  }
  .wert {
    font-size: 1.5rem;
    font-weight: 700;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }
  .wert.akzent {
    color: var(--akzent);
  }
  .wert.neu,
  .anzahl .neu {
    color: var(--gut);
  }
  .anzahl .neu {
    font-weight: 600;
  }
  /* Schwierige Karten: oft vergessene Züge in Bernstein */
  .schwer {
    color: var(--warnung);
    font-weight: 600;
    font-size: var(--schrift-klein);
    white-space: nowrap;
  }
  .schwierige {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin: 0.6rem 0 0;
    padding: 0.55rem 0.7rem;
    border: 1px solid color-mix(in srgb, var(--warnung) 35%, transparent);
    border-radius: var(--radius-klein);
    background: color-mix(in srgb, var(--warnung) 6%, transparent);
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .schwierige strong {
    display: block;
    color: var(--warnung);
  }
  .schwierige button {
    flex-shrink: 0;
  }
  /* Tageslimit für neue Karten, direkt unter den Kacheln */
  .tageslimit {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.8rem;
    margin: 0.6rem 0 0.2rem;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .tageslimit label {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .tageslimit select {
    font: inherit;
    font-size: var(--schrift-neben);
    color: var(--text);
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 8px;
    padding: 0.25rem 0.4rem;
  }
  /* Am Handy sagt die Zeile über dem Brett dasselbe, so bleibt der Hinweis-Knopf sichtbar */
  @media (max-width: 900px) {
    .neuhinweis {
      display: none;
    }
  }
  .neuhinweis {
    margin: 0.6rem 0 0;
    padding: 0.5rem 0.7rem;
    border-left: 3px solid var(--gut);
    background: var(--gut-flaeche);
    border-radius: 0 var(--radius-klein) var(--radius-klein) 0;
    font-size: var(--schrift-text);
    line-height: 1.4;
  }
  .label {
    font-size: var(--schrift-klein);
    color: var(--text-leise);
  }
  .gross {
    width: 100%;
    padding: 0.7rem;
    font-size: 1rem;
  }
  .sicherung {
    margin-bottom: 1rem;
    padding: 0.75rem 0.9rem;
    border: 1px solid var(--akzent-dunkel);
    border-radius: var(--radius-klein);
    background: var(--flaeche-hoch);
    font-size: var(--schrift-text);
    color: var(--text-leise);
  }
  .sicherung p {
    margin: 0 0 0.6rem;
  }
  .sicherung strong {
    display: block;
    color: var(--text);
  }
  .sicherung .knoepfe {
    display: flex;
    gap: 0.5rem;
  }
  .nichtsfaellig {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding: 0.7rem;
    border: 1px dashed var(--rand);
    border-radius: var(--radius-klein);
    text-align: center;
    color: var(--text-leise);
    font-size: var(--schrift-neben);
  }
  .nichtsfaellig strong {
    color: var(--text);
    font-size: var(--schrift-text);
    font-weight: 600;
  }
  .spaeter {
    display: none;
    margin: 0;
    color: var(--text-leise);
    font-size: var(--schrift-text);
  }
  /* Am Handy steht die Begrüßung über dem Brett, hier wäre sie doppelt */
  @media (max-width: 900px) {
    .oben .begruessung {
      display: none;
    }
    .oben .spaeter {
      display: block;
    }
  }
  .weitergehts {
    margin: 1rem 0;
    padding-top: 0.2rem;
    border-top: 1px solid var(--rand);
  }
  .weitergehts .knoepfe {
    display: grid;
    gap: 0.5rem;
  }
  .link {
    background: none;
    border: none;
    padding: 0;
    color: var(--akzent);
    text-decoration: underline;
  }

  .rundenfehler {
    margin: 0.5rem 0 1rem;
    text-align: left;
  }
  .rundenfehler h3 {
    margin: 0 0 0.4rem;
    font-size: var(--schrift-neben);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-leise);
  }
  .rundenfehler ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .rundenfehler li button {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.25rem 0.6rem;
    width: 100%;
    padding: 0.45rem 0.6rem;
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    background: var(--flaeche-hoch);
    text-align: left;
    font-size: var(--schrift-text);
  }
  .rundenfehler li button:hover {
    border-color: var(--akzent-dunkel);
  }
  .rundenfehler .linie {
    color: var(--text-leise);
  }
  .rundenfehler .richtig {
    color: var(--gut);
    font-weight: 700;
  }
  .rundenfehler .gespielt {
    color: var(--schlecht);
    font-size: var(--schrift-neben);
  }
  .rundenfehler p {
    margin: 0.4rem 0 0;
    font-size: var(--schrift-klein);
    color: var(--text-sehr-leise);
  }
  .ergebnis {
    text-align: center;
    background: var(--gut-flaeche);
    border: 1px solid color-mix(in srgb, var(--gut) 30%, transparent);
    border-radius: var(--radius);
    padding: 1rem;
    margin-bottom: 1rem;
  }
  .ergebnis .symbol {
    font-size: 1.8rem;
    color: var(--gut);
  }
  .ergebnis p {
    color: var(--text-leise);
  }

  .kartenliste {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .ordnerhilfe {
    margin: -0.3rem 0 0.6rem;
    font-size: var(--schrift-neben);
    color: var(--text-sehr-leise);
  }
  .ordner {
    margin-left: 0.9rem;
  }
  .ordner.oben {
    margin-left: 0;
    margin-bottom: 0.4rem;
  }
  .mappensymbol {
    color: var(--text-leise);
  }
  .ordner summary {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.35rem 0.5rem;
    border-radius: 6px;
    cursor: pointer;
    font-size: var(--schrift-text);
  }
  .ordner summary:hover {
    background: var(--flaeche-hoch);
  }
  .ordner.mappe > summary,
  .ordner.repertoire > summary {
    font-weight: 700;
  }
  .ordner.variante > summary {
    color: var(--text-leise);
  }
  .ordnername {
    flex: 1;
  }
  .anzahl {
    font-size: var(--schrift-klein);
    color: var(--text-leise);
    white-space: nowrap;
  }
  .anzahl .jetzt {
    color: var(--akzent);
    font-weight: 600;
  }
  .ueben {
    padding: 0.15rem 0.5rem;
    font-size: var(--schrift-klein);
  }
  .ordner .kartenliste {
    margin-left: 1.2rem;
  }
  .bereich {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    margin-bottom: 0.75rem;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .bereich select {
    font: inherit;
    font-size: var(--schrift-text);
    color: var(--text);
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 8px;
    padding: 0.45rem 0.6rem;
  }
  .bereichhilfe {
    margin: 0.5rem 0 0;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .bereichhilfe .link {
    border: none;
    background: none;
    padding: 0;
    color: var(--akzent);
    font-size: inherit;
    cursor: pointer;
  }
  .herkunft {
    font-size: var(--schrift-klein);
    color: var(--text-leise);
  }
  .anderes {
    margin: 0.4rem 0 0;
    font-size: var(--schrift-neben);
    color: var(--warnung);
  }
  .vorbereitung {
    font-size: var(--schrift-klein);
    color: var(--akzent);
    margin-bottom: 0.3rem;
  }
  .kartenliste li {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-items: center;
    gap: 0.6rem;
    padding: 0.4rem 0.5rem;
    border-radius: 6px;
    font-size: var(--schrift-text);
  }
  .kartenliste li:hover {
    background: var(--flaeche-hoch);
  }
  .farbpunkt {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #e7e9ef;
    border: 1px solid #59617a;
  }
  .farbpunkt.schwarz {
    background: #0a0c10;
  }
  .linie {
    font-variant-numeric: tabular-nums;
  }
  .eroeffnung {
    display: block;
    font-size: var(--schrift-klein);
    color: var(--text-sehr-leise);
  }
  .faellig {
    font-size: var(--schrift-klein);
    color: var(--text-leise);
    white-space: nowrap;
  }
  .faellig.jetzt {
    color: var(--akzent);
    font-weight: 600;
  }
  .entfernen {
    background: none;
    border: none;
    padding: 0 0.3rem;
    color: var(--text-sehr-leise);
    font-size: 1.1rem;
    line-height: 1;
  }
  .entfernen:hover:not(:disabled) {
    background: none;
    color: var(--schlecht);
  }

  /* Laufende Sitzung */
  .fortschritt {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.7rem;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
    font-variant-numeric: tabular-nums;
  }
  .leiste {
    height: 6px;
    border-radius: 3px;
    background: var(--grund);
    overflow: hidden;
  }
  .leiste div {
    height: 100%;
    background: linear-gradient(90deg, var(--akzent), var(--akzent-hell));
    transition: width 0.3s;
  }
  .gut {
    color: var(--gut);
  }
  .schlecht {
    color: var(--schlecht);
  }
  .frage {
    margin: 1.2rem 0;
    padding: 1rem 1.1rem;
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    border-radius: var(--radius);
  }
  .farbe {
    color: var(--text-leise);
    font-size: var(--schrift-text);
  }
  .linie.gross {
    margin-top: 0.5rem;
    font-size: 1.15rem;
    font-weight: 600;
  }
  .aktionen {
    display: flex;
    gap: 0.5rem;
    margin-top: 1rem;
  }
  .hinweistext {
    color: var(--text-sehr-leise);
    font-size: var(--schrift-neben);
  }
</style>

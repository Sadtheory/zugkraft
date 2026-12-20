<!--
  Trainingsansicht: fällige Lernkarten abfragen. Das Brett spielt die Linie vor,
  dann sucht man den eigenen Zug. FSRS plant die nächste Wiederholung.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import type Schachbrett from './Schachbrett.svelte'
  import KartenAustausch from './KartenAustausch.svelte'
  import { kartei } from '../lernen/kartei.svelte'
  import { Sitzung } from '../training/sitzung'
  import { frageText } from '../repertoire/karten'
  import { bibliotheksOrdner, type Ordner } from '../lernen/ordner'
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import { istNeu } from '../srs/scheduler'
  import { heuteDran, NEU_PRO_TAG_WAHL, tagesplan } from '../srs/tagesplan'
  import type { Lernkarte } from '../repertoire/typen'
  import { beispielAnlegen, beispielDa } from '../lernen/beispiel'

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
    /** wechselt zum Reiter mit der Theorie-Auswertung */
    zurAnalyse: () => void
    /** Status, Fehlerhinweis und Weiter-Karte für die Anzeige am Brett */
    anzeige?: BrettAnzeige | null
  }

  let { brett, aktiv, laeuft = $bindable(false), zurAnalyse, anzeige = $bindable(null) }: Props = $props()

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
    const namen = bibliothek.repertoires.filter((r) => r.kartenIds.includes(k.id)).map((r) => `„${r.name}“`)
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
        ? 'Die Linie wird vorgespielt …'
        : phase === 'zeigen'
          ? `Neuer Zug: Spiel ${san} nach.`
          : phase === 'gemerkt'
            ? `Gemerkt: ${san}. Abgefragt wird er am Ende der Runde.`
            : phase === 'frage' && korrektur
          ? `Spiele jetzt den richtigen Zug ${san}.`
          : phase === 'frage'
            ? 'Was spielst du hier? Zieh auf dem Brett.'
            : phase === 'richtig'
              ? `Richtig! ${san}`
              : `Nicht ganz. Richtig ist ${san}.`
    anzeige = {
      status,
      art: phase === 'richtig' || phase === 'gemerkt' ? 'gut' : phase === 'falsch' || korrektur ? 'schlecht' : 'neutral',
      banner:
        phase === 'zeigen'
          ? `Neuer Zug: ${san}`
          : phase === 'falsch'
          ? `Nicht ganz, richtig ist ${san}`
          : phase === 'frage' && korrektur
            ? `Zieh jetzt ${san}`
            : phase === 'frage' && anderesRepertoire
              ? 'Anderes Repertoire, versuch es noch einmal'
              : null,
      bannerNeu: phase === 'zeigen',
      weiter: wartetAufWeiter
        ? { titel: phase === 'gemerkt' ? `Neu: ${san}` : korrektur ? `Richtig ist ${san}` : `✓ Richtig: ${san}`, text: karte.kommentar }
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

  async function starten() {
    if (!kartei.geladen) await kartei.laden()
    vorbereitung = null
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
    sitzung = new Sitzung(ordner.karten, kartei.jetzt, true)
    standAktualisieren()
    await naechste()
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

  /** Karten mit Kommentar warten auf "Weiter", damit man die Erklärung lesen kann */
  function weiterNachRichtig(ms: number) {
    if (karte?.kommentar) wartetAufWeiter = true
    else setTimeout(naechste, ms)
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
      anderesRepertoire = `${san} spielst du in ${repertoiresVon(fremd) || 'einem anderen Repertoire'}. Gefragt ist der Zug aus ${repertoiresVon(karte) || 'diesem Repertoire'}.`
      brett.sperren(true)
      setTimeout(() => {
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
        setTimeout(() => {
          brett?.zurueck()
          richtigenZugZeigen()
          brett?.sperren(false)
        }, 600)
      }
      return
    }

    const gezoegert = hinweisGenutzt || Date.now() - startzeit > ZOEGERN_SEKUNDEN * 1000
    const bewertet = sitzung.antworte(san, gezoegert)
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
      setTimeout(() => {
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
      ? `${san} spielst du in ${repertoiresVon(fremd) || 'einem anderen Repertoire'}. Hier lernst du den Zug aus ${repertoiresVon(karte) || 'diesem Repertoire'}.`
      : null
    setTimeout(() => {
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
    brett?.abbrechen()
    phase = 'uebersicht'
    karte = null
    sitzung = null
  }

  function faelligText(k: Lernkarte): string {
    const ms = new Date(k.fsrs.due).getTime() - kartei.jetzt.getTime()
    if (ms <= 0) return istNeu(k) ? 'neu' : 'fällig'
    const minuten = Math.round(ms / 60_000)
    if (minuten < 60) return `in ${minuten} Min.`
    const stunden = Math.round(minuten / 60)
    if (stunden < 24) return `in ${stunden} Std.`
    const tage = Math.round(stunden / 24)
    return tage === 1 ? 'morgen' : `in ${tage} Tagen`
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
  /** Wiederholungen und neue Karten für heute im gewählten Bereich */
  const planHier = $derived(gewaehlt ? tagesplan(gewaehlt.karten, kartei.jetzt, kartei.neuFrei) : kartei.plan)
  const faelligHier = $derived(heuteDran(planHier))
  /** Wie viele Karten heute in einer Gruppe drankommen, neue nur bis zum Tageslimit */
  const heuteIn = (karten: Lernkarte[]) => heuteDran(tagesplan(karten, kartei.jetzt, kartei.neuFrei)).length
  const istFaellig = (k: Lernkarte) => new Date(k.fsrs.due) <= kartei.jetzt
  /** fällige Wiederholung, also schon geübt und wieder dran */
  const istWiederholung = (k: Lernkarte) => !istNeu(k) && istFaellig(k)
  const limitText = (n: number) => (n === 0 ? 'ohne Limit' : `${n} pro Tag`)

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
    if (planHier.wartend) return 'Morgen kommen neue Karten dazu.'
    let erste: Lernkarte | null = null
    for (const k of bereichKarten) if (!erste || new Date(k.fsrs.due) < new Date(erste.fsrs.due)) erste = k
    return erste ? `Die nächste Wiederholung ist ${faelligText(erste)} fällig.` : null
  })

  const repName = (id: string | undefined) => bibliothek.repertoires.find((r) => r.id === id)?.name ?? ''

  /** Entfernt eine Karte. Im Repertoire nur dort, die Karte bleibt in anderen Repertoires erhalten. */
  function entfernen(k: Lernkarte, repertoireId?: string) {
    const text = `Lernkarte "${frageText(k)} → ${k.san}"`
    if (!repertoireId) {
      if (confirm(`${text} entfernen? Ihr Lernstand geht dabei verloren.`)) void kartei.entfernen(k.id)
      return
    }
    const bleibt = !bibliothek.nurHier(repertoireId, [k.id]).length
    const folge = bleibt ? 'In einem anderen Repertoire bleibt sie samt Lernstand.' : 'Ihr Lernstand geht dabei verloren.'
    if (confirm(`${text} aus „${repName(repertoireId)}“ entfernen? ${folge}`)) void bibliothek.herausnehmen(repertoireId, [k.id])
  }

  /** Was beim Löschen einer Gruppe weg ist, in Worten */
  function gruppenText(o: Ordner, anzahlReps: number): string {
    if (o.ebene === 'mappe') {
      const reps = anzahlReps === 1 ? 'einem Repertoire' : `${anzahlReps} Repertoires`
      // Die festen Ordner "Weiß" und "Schwarz" bleiben stehen, nur ihr Inhalt geht
      return bibliothek.mappen.find((m) => m.id === o.mappeId)?.farbe ? `Alles im Ordner „${o.name}“ mit ${reps}` : `Ordner „${o.name}“ mit ${reps}`
    }
    if (o.ebene === 'repertoire') return `Repertoire „${o.name}“`
    if (o.ebene === 'kapitel') return o.kapitelId ? `Kapitel „${o.name}“ aus „${repName(o.repertoireId)}“` : `Alle Karten ohne Kapitel aus „${repName(o.repertoireId)}“`
    return `„${o.name}“ aus „${repName(o.repertoireId)}“`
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
      weg ? `${weg} ${weg === 1 ? 'Karte verschwindet' : 'Karten verschwinden'} samt Lernstand.` : 'Keine Karte verschwindet ganz.',
      bleiben ? `${bleiben} ${bleiben === 1 ? 'Karte bleibt, weil sie' : 'Karten bleiben, weil sie'} auch in einem anderen Repertoire ${bleiben === 1 ? 'steht' : 'stehen'}.` : '',
    ]
    if (!confirm(`${gruppenText(o, repIds.length)} löschen?\n\n${folgen.join(' ').trim()}`)) return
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
        <h2>{vorbereitung ? `${vorbereitung} geübt` : 'Runde geschafft'}</h2>
        <p>
          {stand.richtig} von {stand.richtig + stand.falsch}
          {stand.richtig + stand.falsch === 1 ? 'Antwort war' : 'Antworten waren'} richtig.
          {#if stand.gezeigt}{stand.gezeigt} {stand.gezeigt === 1 ? 'neuer Zug' : 'neue Züge'} gelernt.{/if}
          {#if naechsteFaelligkeit}Die nächste Karte ist {faelligText(naechsteFaelligkeit)} fällig.{/if}
        </p>
        <button type="button" onclick={() => (phase = 'uebersicht')}>Zur Übersicht</button>
      </div>
    {/if}

    {#if bereiche.length > 1}
      <label class="bereich">
        <span>Trainieren</span>
        <select bind:value={bereich}>
          <option value="alle">Alle Repertoires gemischt</option>
          {#each bereiche as b (b.schluessel)}
            <option value={b.schluessel}>{'\u00a0\u00a0\u00a0'.repeat(b.tiefe)}{b.name} ({heuteIn(b.karten)} heute)</option>
          {/each}
        </select>
      </label>
    {/if}

    <div class="kacheln">
      <div class="kachel" title="Schon geübte Karten, die heute wiederholt werden">
        <div class="wert akzent">{planHier.wiederholungen.length}</div>
        <div class="label">Wiederholen</div>
      </div>
      <div class="kachel" title="Neue Karten, die heute dazukommen">
        <div class="wert neu">{planHier.neue.length}</div>
        <div class="label">Neu heute</div>
      </div>
      <div class="kachel">
        <div class="wert">{bereichKarten.length}</div>
        <div class="label">Karten</div>
      </div>
    </div>

    {#if faelligHier.length}
      <button type="button" class="primaer gross" disabled={!brett} onclick={starten}>Training starten ({faelligHier.length})</button>
    {:else}
      <!-- Kein Knopf, wenn es nichts zu tun gibt: Ein grauer Kasten sagt, wann es weitergeht -->
      <div class="nichtsfaellig" role="status">
        <strong>{gewaehlt ? `In „${gewaehlt.name}“ ist gerade nichts fällig` : 'Gerade nichts fällig'}</strong>
        {#if naechsteHier}<span>{naechsteHier}</span>{:else if !kartei.karten.length}<span>Lege zuerst Lernkarten an, wie unten beschrieben.</span>{/if}
      </div>
    {/if}
    <div class="tageslimit">
      <label>
        <span>Neue Karten</span>
        <select value={kartei.neuProTag} onchange={(e) => kartei.limitSetzen(Number(e.currentTarget.value))}>
          {#each NEU_PRO_TAG_WAHL as n (n)}<option value={n}>{limitText(n)}</option>{/each}
        </select>
      </label>
      <span class="limithilfe">
        {#if kartei.neuHeute}Heute {kartei.neuHeute} neu gelernt.{/if}
        {#if planHier.wartend}{planHier.wartend} weitere neue {planHier.wartend === 1 ? 'Karte wartet' : 'Karten warten'} auf die nächsten Tage.{/if}
      </span>
    </div>

    {#if gewaehlt}
      <p class="bereichhilfe">
        Nur Karten aus „{gewaehlt.name}“.
        {#if kartei.faellig.length > faelligHier.length}Insgesamt sind {kartei.faellig.length} fällig.{/if}
        <button type="button" class="link" onclick={() => (bereich = 'alle')}>Alle gemischt trainieren</button>
      </p>
    {:else if bereiche.length > 1}
      <p class="bereichhilfe">Zugkraft mischt die Karten aller Repertoires und spielt zusammenhängende Linien nacheinander.</p>
    {/if}

    {#if !kartei.karten.length}
      <div class="leer">
        <p>Du hast noch keine Lernkarten. So bekommst du welche:</p>
        <ol>
          <li>Spiele auf dem Brett eine Linie aus deinem Repertoire. Tippe dann unter dem Brett auf „als Weiß“ oder „als Schwarz“.</li>
          <li>Oder lies unter „Repertoire“ mit „↑ Importieren“ eine PGN-Datei oder eine Lichess-Studie ein.</li>
          <li>Oder übernimm unter <button type="button" class="link" onclick={zurAnalyse}>Partien → Meistertheorie</button> die Stellungen, in denen du die Theorie verlassen hast. Dafür brauchst du eine Lichess-Anmeldung.</li>
        </ol>
        {#if !beispielDa()}
          <div class="beispiel">
            <p>Erst mal ausprobieren? Das Beispiel legt sieben Karten Italienisch für Weiß an. Mit × unter „Deine Karten“ löschst du es wieder.</p>
            <button type="button" class="primaer" onclick={() => void beispielAnlegen()}>Beispiel ausprobieren</button>
          </div>
        {/if}
      </div>
    {:else}
      <h3>Deine Karten</h3>
      <p class="ordnerhilfe">Mit ▶ übst du alle Karten eines Ordners, Repertoires oder Kapitels, auch die noch nicht fälligen. So bereitest du dich gezielt auf einen Gegner vor. Mit × löschst du eine ganze Gruppe samt Karten, Zugkraft fragt vorher nach.</p>
      {#snippet ordnerAnzeigen(o: Ordner, oben = false, imOrdner = false)}
        {@const faellige = o.karten.filter(istWiederholung).length}
        {@const neue = o.karten.filter(istNeu).length}
        <details class="ordner {o.ebene}" class:oben open={o.ebene === 'mappe' || oben || imOrdner}>
          <summary>
            {#if o.ebene === 'mappe'}<span class="mappensymbol" aria-hidden="true">▤</span>{/if}
            {#if o.ebene === 'repertoire'}<span class="farbpunkt" class:schwarz={o.farbe === 'black'}></span>{/if}
            <span class="ordnername">{o.name}</span>
            <span class="anzahl">{o.karten.length}{#if faellige}{' · '}<span class="jetzt">{faellige} fällig</span>{/if}{#if neue}{' · '}<span class="neu">{neue} neu</span>{/if}</span>
            <button
              type="button"
              class="ueben"
              title="Alle {o.karten.length} Karten aus {o.name} üben"
              disabled={!brett}
              onclick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                void ordnerUeben(o)
              }}>▶ Üben</button
            >
            <button
              type="button"
              class="entfernen"
              aria-label="{o.name} löschen"
              title="{o.name} samt Karten löschen"
              onclick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                gruppeLoeschen(o)
              }}>×</button
            >
          </summary>
          {#if o.unterordner.length}
            {#each o.unterordner as u (u.schluessel)}
              {@render ordnerAnzeigen(u, false, o.ebene === 'mappe')}
            {/each}
          {:else}
            <ul class="kartenliste">
              {#each o.karten as k (k.id)}
                <li>
                  <span class="linie">{frageText(k)}</span>
                  <span class="faellig" class:jetzt={istFaellig(k)}>{faelligText(k)}</span>
                  <button type="button" class="entfernen" title="Karte entfernen" aria-label="Karte {frageText(k)} → {k.san} entfernen" onclick={() => entfernen(k, o.repertoireId)}>×</button>
                </li>
              {/each}
            </ul>
          {/if}
        </details>
      {/snippet}
      {#each ordner as o (o.schluessel)}
        {@render ordnerAnzeigen(o, true)}
      {/each}
    {/if}

    <KartenAustausch />
  {:else if karte}
    <div class="fortschritt">
      <span>{Math.min(stand.erledigt + (phase === 'frage' || phase === 'vorspielen' || phase === 'zeigen' ? 1 : 0), stand.gesamt)} / {stand.gesamt}</span>
      <div class="leiste"><div style:width="{(100 * stand.erledigt) / Math.max(stand.gesamt, 1)}%"></div></div>
      <span class="zaehler"><span class="gut">{stand.richtig}</span> · <span class="schlecht">{stand.falsch}</span></span>
    </div>

    <div class="frage">
      {#if vorbereitung}<div class="vorbereitung">Gezielt üben: {vorbereitung}</div>{/if}
      <div class="farbe">Du spielst <strong>{karte.farbe === 'white' ? 'Weiß' : 'Schwarz'}</strong></div>
      {#if karte.eroeffnung}<div class="eroeffnung">{karte.eroeffnung}</div>{/if}
      {#if herkunft}<div class="herkunft">aus {herkunft}</div>{/if}
      <div class="linie gross">{frageText(karte)}</div>
      {#if phase === 'zeigen'}
        <p class="neuhinweis"><strong>Neuer Zug.</strong> Spiel den grünen Pfeil auf dem Brett nach. Abgefragt wird er am Ende der Runde.</p>
      {/if}
    </div>
    {#if anderesRepertoire}<p class="anderes">{anderesRepertoire}</p>{/if}

    <!-- Status, Erklärung und "Weiter" zeigt die App direkt am Brett -->
    {#if karte.kommentar && phase === 'frage' && korrektur}
      <blockquote class="kommentar">
        <span class="kommentar-titel">Erklärung zu {karte.san}</span>
        {karte.kommentar}
      </blockquote>
    {/if}

    <div class="aktionen">
      <button type="button" onclick={hinweis} disabled={phase !== 'frage' || hinweisGenutzt || korrektur} title="Markiert das Feld, auf dem deine Figur landen soll (Taste H)">Hinweis (H)</button>
      <button type="button" onclick={abbrechen}>Beenden</button>
    </div>
    <p class="hinweistext">Der Hinweis markiert grün, wo deine Figur landen soll, bei einer Rochade die Felder von König und Turm. Mit Hinweis oder nach mehr als {ZOEGERN_SEKUNDEN} Sekunden zählt eine richtige Antwort als schwer. Die Karte kommt dann früher wieder.</p>
  {/if}
</section>

<style>
  .kommentar {
    margin: 0.8rem 0 0;
    padding: 0.7rem 0.9rem;
    border-left: 3px solid var(--akzent);
    background: var(--flaeche-hoch);
    border-radius: 0 var(--radius-klein) var(--radius-klein) 0;
    font-size: 0.9rem;
    line-height: 1.45;
  }
  .kommentar-titel {
    display: block;
    font-size: 0.75rem;
    color: var(--text-leise);
    margin-bottom: 0.25rem;
  }
  h2 {
    margin: 0.3rem 0;
    font-size: 1.15rem;
  }
  h3 {
    font-size: 0.78rem;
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
  /* Tageslimit für neue Karten, direkt unter den Kacheln */
  .tageslimit {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.8rem;
    margin: 0.6rem 0 0.2rem;
    font-size: 0.8rem;
    color: var(--text-leise);
  }
  .tageslimit label {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .tageslimit select {
    font: inherit;
    font-size: 0.85rem;
    color: var(--text);
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 8px;
    padding: 0.25rem 0.4rem;
  }
  /* Am Handy sagt die Zeile über dem Brett dasselbe, so bleibt der Hinweis-Knopf sichtbar */
  @media (max-width: 800px) {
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
    font-size: 0.88rem;
    line-height: 1.4;
  }
  .label {
    font-size: 0.78rem;
    color: var(--text-leise);
  }
  .gross {
    width: 100%;
    padding: 0.7rem;
    font-size: 1rem;
  }
  .leer {
    margin-top: 1.2rem;
    color: var(--text-leise);
    font-size: 0.9rem;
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
    font-size: 0.85rem;
  }
  .nichtsfaellig strong {
    color: var(--text);
    font-size: 0.95rem;
    font-weight: 600;
  }
  .beispiel {
    margin-top: 1rem;
    padding: 0.8rem;
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    background: var(--flaeche-hoch);
  }
  .beispiel p {
    margin: 0 0 0.6rem;
  }
  .leer ol {
    padding-left: 1.2rem;
  }
  .leer li {
    margin-bottom: 0.4rem;
  }
  .link {
    background: none;
    border: none;
    padding: 0;
    color: var(--akzent);
    text-decoration: underline;
  }

  .ergebnis {
    text-align: center;
    background: var(--gut-flaeche);
    border: 1px solid rgba(74, 222, 128, 0.3);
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
    font-size: 0.8rem;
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
    font-size: 0.9rem;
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
    font-size: 0.78rem;
    color: var(--text-leise);
    white-space: nowrap;
  }
  .anzahl .jetzt {
    color: var(--akzent);
    font-weight: 600;
  }
  .ueben {
    padding: 0.15rem 0.5rem;
    font-size: 0.75rem;
  }
  .ordner .kartenliste {
    margin-left: 1.2rem;
  }
  .bereich {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    margin-bottom: 0.75rem;
    font-size: 0.8rem;
    color: var(--text-leise);
  }
  .bereich select {
    font: inherit;
    font-size: 0.95rem;
    color: var(--text);
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 8px;
    padding: 0.45rem 0.6rem;
  }
  .bereichhilfe {
    margin: 0.5rem 0 0;
    font-size: 0.8rem;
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
    font-size: 0.78rem;
    color: var(--text-leise);
  }
  .anderes {
    margin: 0.4rem 0 0;
    font-size: 0.85rem;
    color: #fbbf24;
  }
  .vorbereitung {
    font-size: 0.78rem;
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
    font-size: 0.9rem;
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
    font-size: 0.78rem;
    color: var(--text-sehr-leise);
  }
  .faellig {
    font-size: 0.78rem;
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
    font-size: 0.85rem;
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
    background: linear-gradient(90deg, var(--akzent), #a5b8ff);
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
    font-size: 0.9rem;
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
    font-size: 0.8rem;
  }
</style>

<!--
  Repertoire-Editor: zeigt das Repertoire einer Farbe als Zugbaum und gleicht ihn
  mit der Linie auf dem Brett ab. Neue Züge übernehmen, Züge ersetzen, Zweige löschen.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import type Schachbrett from './Schachbrett.svelte'
  import BaumZweig from './BaumZweig.svelte'
  import RepertoireImport from './RepertoireImport.svelte'
  import RepertoireDieb from './RepertoireDieb.svelte'
  import { kartei } from '../lernen/kartei.svelte'
  import { kartenAusLinie } from '../repertoire/karten'
  import {
    anzahlLinien,
    baueBaum,
    findeKnoten,
    kartenImZweig,
    pruefeLinie,
    tiefe,
    zugMitNummer,
    type Konflikt,
  } from '../repertoire/baum'
  import { ausRepertoireBaum, kapitelMeldung, repertoireExportieren } from '../repertoire/pgnExport'
  import LichessStudie from './LichessStudie.svelte'
  import type { Farbe } from '../repertoire/typen'

  interface Props {
    brett: ReturnType<typeof Schachbrett> | null
    /** Züge auf dem Brett */
    verlauf: string[]
    /** true, wenn die Züge auf dem Brett ab der Grundstellung gespielt wurden */
    vomStart: boolean
    /** angezeigte Farbe, von außen setzbar, etwa aus dem Partienabgleich */
    farbe?: Farbe
  }

  let { brett, verlauf, vomStart, farbe = $bindable('white') }: Props = $props()

  const FARBNAME: Record<Farbe, string> = { white: 'Weiß', black: 'Schwarz' }

  let meldung = $state<string | null>(null)
  let importOffen = $state(false)
  let baumElement = $state<HTMLElement | null>(null)
  let diebOffen = $state(false)

  const baum = $derived(baueBaum(kartei.karten, farbe))
  const anzahl = $derived({
    white: kartei.karten.filter((k) => k.farbe === 'white').length,
    black: kartei.karten.filter((k) => k.farbe === 'black').length,
  })
  const pruefung = $derived(vomStart ? pruefeLinie(verlauf, farbe, kartei.karten) : null)
  const aktuell = $derived(vomStart ? findeKnoten(baum, verlauf) : undefined)
  const amZug = $derived<Farbe>(verlauf.length % 2 === 0 ? 'white' : 'black')
  const aktivSchluessel = $derived(vomStart ? verlauf.join(' ') : '')
  const kartenHier = $derived(vomStart && verlauf.length ? kartenImZweig(kartei.karten, farbe, verlauf) : [])

  // Der aktuelle Zug im Baum bleibt im sichtbaren Bereich, auch beim Blättern mit den Pfeiltasten
  $effect(() => {
    void aktivSchluessel
    baumElement?.querySelector('.zug.aktiv')?.scrollIntoView({ block: 'nearest' })
  })

  // Meldungen gelten nur für die Linie, bei der sie entstanden sind
  $effect(() => {
    void verlauf
    meldung = null
  })

  function waehlen(pfad: string[]) {
    brett?.setzeLinie(pfad, farbe)
  }

  function farbeWaehlen(neu: Farbe) {
    farbe = neu
    brett?.setzeLinie(vomStart ? verlauf : [], neu)
  }

  async function uebernehmen() {
    const { neu } = await kartei.hinzufuegen(kartenAusLinie(verlauf, farbe))
    meldung = `${neu} ${neu === 1 ? 'Zug' : 'Züge'} ins Repertoire übernommen.`
  }

  async function ersetzen(k: Konflikt) {
    const alterZweig = kartenImZweig(kartei.karten, farbe, [...verlauf.slice(0, k.index), k.alt])
    const dieseStellung = kartei.karten.filter((karte) => karte.farbe === farbe && karte.stellung === k.stellung)
    const ids = [...new Set([...alterZweig, ...dieseStellung].map((karte) => karte.id))]
    const frage =
      `Statt ${k.alt} spielst du hier künftig ${k.neu}. ` +
      `Dabei werden ${ids.length} Karte${ids.length === 1 ? '' : 'n'} im alten Zweig samt Lernstand gelöscht. Fortfahren?`
    if (!confirm(frage)) return
    await kartei.entfernenMehrere(ids)
    const { neu } = await kartei.hinzufuegen(kartenAusLinie(verlauf, farbe))
    meldung = `${k.neu} steht jetzt im Repertoire. ${neu} neue Karte${neu === 1 ? '' : 'n'}.`
  }

  async function zweigLoeschen() {
    const ids = kartenHier.map((k) => k.id)
    const frage = `Den Zweig ab ${zugMitNummer(verlauf)} mit ${ids.length} Karte${ids.length === 1 ? '' : 'n'} samt Lernstand löschen?`
    if (!ids.length || !confirm(frage)) return
    await kartei.entfernenMehrere(ids)
    brett?.setzeLinie(verlauf.slice(0, -1), farbe)
  }

  let exportMeldung = $state<string | null>(null)
  let studieOffen = $state(false)
  /** Lädt das Repertoire dieser Farbe als PGN-Datei herunter, ein Kapitel pro Eröffnung */
  async function pgnExport() {
    const kapitel = await repertoireExportieren(ausRepertoireBaum(baum), { titel: 'Mein Repertoire', farbe })
    exportMeldung = kapitelMeldung(kapitel)
  }
</script>

<section>
  <div class="umschalter" role="group" aria-label="Farbe">
    {#each ['white', 'black'] as const as f (f)}
      <button type="button" class:aktiv={farbe === f} onclick={() => farbeWaehlen(f)}>
        <span class="stein" class:schwarz={f === 'black'}></span>
        {FARBNAME[f]}
        <span class="anzahl">{anzahl[f]}</span>
      </button>
    {/each}
  </div>

  <div class="leiste">
    <p class="kennzahlen">
      {#if baum.kinder.length}
        {baum.karten} Karten · {anzahlLinien(baum)} Linien · bis Zug {tiefe(baum)}
      {/if}
    </p>
    {#if !importOffen && !diebOffen}
      <span class="knopfreihe">
        <button type="button" class="importknopf" onclick={() => (diebOffen = true)} title="Repertoire einer anderen Person aus ihren Lichess-Partien übernehmen">Klauen</button>
        <button type="button" class="importknopf" onclick={() => (importOffen = true)}>↥ Importieren</button>
        <button type="button" class="importknopf" disabled={!baum.kinder.length} onclick={pgnExport} title="Für eine Lichess-Studie oder ChessBase: ein Kapitel pro Eröffnung">↓ PGN</button>
        <button type="button" class="importknopf" disabled={!baum.kinder.length} onclick={() => (studieOffen = !studieOffen)} aria-expanded={studieOffen} title="Direkt als Lichess-Studie anlegen, ein Kapitel pro Eröffnung">→ Studie</button>
      </span>
    {/if}
  </div>

  {#if exportMeldung && !importOffen && !diebOffen}<p class="exportmeldung">{exportMeldung}</p>{/if}
  {#if studieOffen && !importOffen && !diebOffen}
    <LichessStudie wurzel={() => ausRepertoireBaum(baum)} titel="Mein Repertoire" {farbe} schliessen={() => (studieOffen = false)} />
  {/if}

  {#if importOffen}
    <RepertoireImport schliessen={() => (importOffen = false)} />
  {/if}
  {#if diebOffen}
    <RepertoireDieb {brett} {verlauf} schliessen={() => (diebOffen = false)} fertig={(f) => (farbe = f)} />
  {/if}

  <!-- Abgleich der Brett-Linie mit dem Repertoire -->
  <div class="status">
    {#if !vomStart}
      <p>Diese Stellung stammt nicht aus einer Linie ab der Grundstellung. Klick auf einen Zug im Baum oder auf „Grundstellung“.</p>
    {:else if pruefung?.konflikt}
      {@const k = pruefung.konflikt}
      <p class="warnung">
        Bei deinem {Math.floor(k.index / 2) + 1}. Zug steht in deinem Repertoire
        <strong>{k.alt}</strong>. Du hast <strong>{k.neu}</strong> gespielt.
      </p>
      <div class="knoepfe">
        <button type="button" class="primaer" onclick={() => ersetzen(k)}>{k.neu} übernehmen</button>
        <button type="button" onclick={() => waehlen([...verlauf.slice(0, k.index), k.alt])}>Zurück zu {k.alt}</button>
      </div>
    {:else if pruefung && pruefung.neueZuege > 0}
      <p>
        Diese Linie enthält <strong>{pruefung.neueZuege}</strong>
        {pruefung.neueZuege === 1 ? 'neuen Zug' : 'neue Züge'} für {FARBNAME[farbe]}.
      </p>
      <div class="knoepfe">
        <button type="button" class="primaer" onclick={uebernehmen}>Ins Repertoire übernehmen</button>
      </div>
    {:else if verlauf.length === 0}
      <p>Grundstellung. Klick auf einen Zug im Baum oder spiele auf dem Brett, um eine Linie anzulegen.</p>
    {:else if aktuell}
      {@const antwort = aktuell.kinder.find((k) => k.eigener)}
      <p>
        {#if amZug === farbe && antwort}
          Nach {zugMitNummer(verlauf)} spielst du {zugMitNummer(antwort.pfad)}.
        {:else}
          {zugMitNummer(verlauf)} ist in deinem Repertoire.
          Spiele mögliche Antworten des Gegners, um weitere Linien anzulegen. Der Explorer zeigt, welche häufig sind.
        {/if}
      </p>
      {#if kartenHier.length}
        <div class="knoepfe">
          <button type="button" class="gefahr" onclick={zweigLoeschen}>
            Zweig löschen ({kartenHier.length} Karte{kartenHier.length === 1 ? '' : 'n'})
          </button>
        </div>
      {/if}
    {:else}
      <p>Der Gegner hat {zugMitNummer(verlauf)} gespielt. Spiele deine Antwort, damit die Linie ins Repertoire kommt.</p>
    {/if}
    {#if meldung}<p class="meldung">{meldung}</p>{/if}
  </div>

  {#if baum.kinder.length}
    <div class="baum" bind:this={baumElement}>
      {#each baum.kinder as kind (kind.san)}
        <BaumZweig knoten={kind} aktiv={aktivSchluessel} jetzt={kartei.jetzt} {waehlen} />
      {/each}
    </div>
    <p class="legende">
      <strong>Fett</strong> sind deine Züge, grau die des Gegners. Ein blauer Punkt heißt: Die Karte ist fällig.
    </p>
  {:else}
    <div class="leer">
      <p>Dein Repertoire für {FARBNAME[farbe]} ist noch leer.</p>
      <p>Spiele auf dem Brett eine Linie ab der Grundstellung und übernimm sie hier. Jeder deiner Züge wird eine Lernkarte, die Züge des Gegners bilden die Verzweigungen.</p>
      <p>Oder importiere eine Lichess-Studie oder eine PGN-Datei mit allen Varianten über „Importieren“.</p>
    </div>
  {/if}
</section>

<style>
  .umschalter {
    display: flex;
    gap: 0.25rem;
    padding: 3px;
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 999px;
  }
  .umschalter button {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--text-leise);
    padding: 0.35rem 0.6rem;
  }
  .umschalter button.aktiv {
    background: var(--flaeche-hover);
    color: var(--text);
  }
  .stein {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #e7e9ef;
    border: 1px solid #59617a;
  }
  .stein.schwarz {
    background: #0a0c10;
  }
  .anzahl {
    font-size: 0.75rem;
    color: var(--text-sehr-leise);
  }
  .leiste {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-top: 0.7rem;
  }
  .kennzahlen {
    margin: 0;
    font-size: 0.82rem;
    color: var(--text-leise);
  }
  .knopfreihe {
    display: flex;
    gap: 0.35rem;
  }
  .importknopf {
    padding: 0.25rem 0.65rem;
    font-size: 0.82rem;
    white-space: nowrap;
  }
  .status {
    margin: 0.9rem 0;
    padding: 0.8rem 0.9rem;
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    font-size: 0.9rem;
  }
  .status p {
    margin: 0;
  }
  .warnung {
    color: #fbbf24;
  }
  .knoepfe {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.7rem;
  }
  .knoepfe button {
    padding: 0.35rem 0.75rem;
    font-size: 0.88rem;
  }
  .gefahr {
    color: var(--schlecht);
  }
  .gefahr:hover:not(:disabled) {
    background: var(--schlecht-flaeche);
    border-color: rgba(248, 113, 113, 0.4);
  }
  .meldung {
    margin-top: 0.6rem !important;
    color: var(--gut);
  }
  .baum {
    padding: 0.3rem 0.2rem;
  }
  .legende {
    margin-top: 0.8rem;
    font-size: 0.8rem;
    color: var(--text-sehr-leise);
  }
  .leer {
    color: var(--text-leise);
    font-size: 0.9rem;
  }
  .exportmeldung {
    margin: 0 0 0.6rem;
    font-size: 0.82rem;
    color: var(--text-leise);
  }
</style>

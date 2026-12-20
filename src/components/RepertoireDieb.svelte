<!--
  Repertoire klauen: Lichess-Namen eingeben, die Partien dieses Spielers laden und
  daraus sein Repertoire für eine Farbe ableiten. Pro Stellung wird der häufigste,
  der erfolgreichste oder der neueste Zug genommen. Vor dem Übernehmen zeigt eine
  Vorschau die Linien und was davon neu ist.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { anmeldung } from '../lichess/anmeldung.svelte'
  import { LichessFehler, partienStreamen } from '../lichess/api'
  import {
    baueSpielerBaum,
    beuteAlsPgn,
    kinderNachHaeufigkeit,
    klaue,
    type DiebModus,
    type GeklauterZug,
    type SpielerBaum,
  } from '../analyse/dieb'
  import { zugMitNummer } from '../repertoire/baum'
  import { kartenAusPartie } from '../repertoire/pgn'
  import type { Farbe } from '../repertoire/typen'
  import { vergleicheMitKartei } from '../repertoire/vorschau'
  import { diebVorschau } from '../analyse/diebVorschau.svelte'
  import { kapitelMeldung, repertoireExportieren } from '../repertoire/pgnExport'
  import LichessStudie from './LichessStudie.svelte'
  import RepertoireZiel, { zielRepertoire } from './RepertoireZiel.svelte'
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import type Schachbrett from './Schachbrett.svelte'

  interface Props {
    brett: ReturnType<typeof Schachbrett> | null
    /** Züge auf dem Brett, damit der passende Zug in der Vorschau markiert wird */
    verlauf: string[]
    schliessen: () => void
    /** nach dem Übernehmen: Editor auf diese Farbe stellen */
    fertig: (farbe: Farbe) => void
  }

  let { brett, verlauf, schliessen, fertig }: Props = $props()

  const aktiv = $derived(verlauf.join(' '))
  let baumElement = $state<HTMLElement | null>(null)

  // Der Zug auf dem Brett bleibt in der Vorschau sichtbar, auch beim Blättern mit den Pfeiltasten
  $effect(() => {
    void aktiv
    baumElement?.querySelector('.zug.aktiv')?.scrollIntoView({ block: 'nearest' })
  })

  const TEMPI = [
    { id: 'bullet', name: 'Bullet' },
    { id: 'blitz', name: 'Blitz' },
    { id: 'rapid', name: 'Rapid' },
    { id: 'classical', name: 'Klassisch' },
  ]
  const MODI: { id: DiebModus; name: string; text: (wer: string) => string }[] = [
    { id: 'haeufig', name: 'Häufigste', text: (wer) => `was ${wer} hier am öftesten spielt` },
    { id: 'erfolg', name: 'Erfolgreichste', text: (wer) => `womit ${wer} hier die meisten Punkte holt` },
    { id: 'neu', name: 'Neueste', text: (wer) => `was ${wer} hier zuletzt gespielt hat` },
  ]
  const FARBNAME: Record<Farbe, string> = { white: 'Weiß', black: 'Schwarz' }

  // Eingaben für den Download
  let name = $state('')
  let farbe = $state<Farbe>('black')
  let anzahl = $state(300)
  let tempo = $state<string[]>(['blitz', 'rapid', 'classical'])

  // Download
  let laedt = $state(false)
  let geladen = $state(0)
  let abbruch: AbortController | null = null
  let fehler = $state<string | null>(null)
  let ergebnis = $state<string | null>(null)

  // Ergebnis des Downloads und Auswahl daraus
  let baum = $state.raw<SpielerBaum | null>(null)
  let spieler = $state('')
  let start = $state('')
  let modus = $state<DiebModus>('haeufig')
  let bisZug = $state(8)
  let minPartien = $state(3)

  const nameGueltig = $derived(/^[A-Za-z0-9_-]{2,30}$/.test(name.trim()))

  async function laden() {
    fehler = null
    ergebnis = null
    laedt = true
    geladen = 0
    abbruch = new AbortController()
    const gesucht = name.trim()
    try {
      const liste = await partienStreamen(gesucht, {
        farbe,
        tempo,
        anzahl,
        token: anmeldung.token,
        beiPartie: (n) => (geladen = n),
        abbruch: abbruch.signal,
      })
      const neu = baueSpielerBaum(liste, gesucht, farbe)
      if (!neu.partien) {
        fehler = `Mit ${FARBNAME[farbe]} gibt es von ${gesucht} keine passenden Partien. Wähle mehr Zeitkontrollen oder die andere Farbe.`
        return
      }
      // Den Namen so schreiben, wie Lichess ihn führt
      const p = liste.find((x) => x.players[farbe].user?.id === gesucht.toLowerCase())
      spieler = p?.players[farbe].user?.name ?? gesucht
      baum = neu
      start = farbe === 'black' ? (kinderNachHaeufigkeit(neu.wurzel)[0]?.san ?? '') : ''
      // Mindestzahl an die Menge anpassen, damit seltene Ausreißer nicht mitkommen
      minPartien = Math.max(2, Math.min(10, Math.round(neu.partien / 60)))
    } catch (f) {
      if ((f as Error).name === 'AbortError') return
      fehler = lichessText(f, gesucht)
    } finally {
      laedt = false
      abbruch = null
    }
  }

  function lichessText(f: unknown, wer: string): string {
    if (f instanceof LichessFehler) {
      if (f.status === 404) return `Auf Lichess gibt es kein Konto „${wer}“.`
      if (f.status === 429) return 'Lichess bremst gerade die Anfragen. Versuch es in einer Minute noch einmal.'
      return `Lichess antwortet mit Fehler ${f.status}.`
    }
    return 'Lichess ist gerade nicht erreichbar. Prüfe deine Internetverbindung.'
  }

  function tempoUmschalten(id: string) {
    tempo = tempo.includes(id) ? tempo.filter((t) => t !== id) : [...tempo, id]
  }

  function zurueck() {
    baum = null
    ergebnis = null
    fehler = null
  }

  /** Mögliche Einstiege: als Schwarz gegen einen ersten Zug, als Weiß mit einem ersten Zug */
  const startOptionen = $derived.by(() => {
    if (!baum) return []
    const zuege = kinderNachHaeufigkeit(baum.wurzel).filter((k) => k.n >= 2 || baum!.partien < 20)
    const liste = zuege.map((k) => ({
      wert: k.san,
      text: `${farbe === 'black' ? 'gegen' : 'mit'} 1. ${k.san} (${k.n} ${k.n === 1 ? 'Partie' : 'Partien'})`,
    }))
    if (farbe === 'white') liste.unshift({ wert: '', text: 'Eröffnungszug nach Auswahl unten' })
    else liste.push({ wert: '', text: 'gegen alle ersten Züge' })
    return liste
  })

  const beute = $derived(
    baum ? klaue(baum, { start: start ? [start] : [], modus, bisHalbzug: bisZug * 2, minPartien }) : null,
  )
  const beutePgn = $derived(beute ? beuteAlsPgn(beute, spieler) : null)
  const karten = $derived(beutePgn ? kartenAusPartie(beutePgn, farbe, `Repertoire von ${spieler}`) : null)

  // Die Vorschau gilt auch für die Pfeiltasten am Brett, solange sie offen ist
  $effect(() => {
    if (beutePgn && !ergebnis) diebVorschau.setzen(spieler, farbe, beutePgn.wurzel)
    else diebVorschau.leeren()
    return () => diebVorschau.leeren()
  })
  let ziel = $state('neu')
  let zielName = $state('')
  /** Ordner für ein neues Repertoire, vorgeschlagen wird der Ordner der Farbe */
  let zielOrdner = $state<string | undefined>(undefined)
  /** Karten des Ziel-Repertoires: Mit ihnen wird die Beute verglichen */
  const zielKarten = $derived.by(() => {
    const r = bibliothek.repertoires.find((x) => x.id === ziel)
    return r ? bibliothek.kartenVon(r) : []
  })
  const vorschau = $derived(karten ? vergleicheMitKartei(zielKarten, [karten]) : null)

  function zeigen(z: GeklauterZug) {
    brett?.setzeLinie(z.knoten.pfad, farbe)
  }

  function prozent(a: number, b: number): string {
    return `${Math.round((100 * a) / Math.max(1, b))} %`
  }

  let exportMeldung = $state<string | null>(null)
  let studieOffen = $state(false)
  /** Lädt die Beute als PGN-Datei herunter, ein Kapitel pro Eröffnung */
  async function pgnExport() {
    if (!beutePgn) return
    const kapitel = await repertoireExportieren(beutePgn.wurzel, { titel: `Repertoire von ${spieler}`, farbe })
    exportMeldung = kapitelMeldung(kapitel)
  }

  // Ein neues Repertoire heißt wie die Person, deren Partien geladen sind
  $effect(() => {
    zielName = `Repertoire von ${spieler}`
  })

  async function uebernehmen() {
    if (!vorschau || !karten) return
    fehler = null
    try {
      const id = await zielRepertoire(ziel, zielName, farbe, zielOrdner)
      const name = bibliothek.repertoires.find((r) => r.id === id)?.name ?? zielName
      const { neu, vorhanden } = await bibliothek.linienAufnehmen(id, karten.karten, vorschau.neu)
      bibliothek.waehlen(id)
      ergebnis =
        `${neu} ${neu === 1 ? 'neue Karte' : 'neue Karten'} aus dem Repertoire von ${spieler} stehen jetzt in „${name}“.` +
        (vorhanden ? ` ${vorhanden} ${vorhanden === 1 ? 'Stellung hattest' : 'Stellungen hattest'} du schon, sie behalten ihren Lernstand.` : '')
      fertig(farbe)
    } catch (f) {
      fehler = `Die Karten konnten nicht gespeichert werden: ${(f as Error).message}`
    }
  }
</script>

{#snippet zweig(liste: GeklauterZug[])}
  <ul>
    {#each liste as z (z.knoten.san)}
      <li>
        <button type="button" class="zug" class:eigen={z.eigener} class:aktiv={z.knoten.pfad.join(' ') === aktiv} onclick={() => zeigen(z)}>
          <span class="san">{zugMitNummer(z.knoten.pfad)}</span>
          {#if z.eigener}
            <span class="info">{prozent(z.knoten.n, z.vorher.n)} gespielt · {prozent(z.knoten.punkte, z.knoten.n)} Punkte</span>
          {:else}
            <span class="info">{z.knoten.n} {z.knoten.n === 1 ? 'Partie' : 'Partien'}</span>
          {/if}
        </button>
        {#if z.kinder.length}{@render zweig(z.kinder)}{/if}
      </li>
    {/each}
  </ul>
{/snippet}

<section class="dieb">
  <div class="kopf">
    <h3>Repertoire klauen</h3>
    <button type="button" class="schliessen" onclick={schliessen} aria-label="Schließen">×</button>
  </div>

  {#if ergebnis}
    <p class="meldung gut">{ergebnis}</p>
    <div class="knoepfe">
      <button type="button" class="primaer" onclick={schliessen}>Zum Repertoire</button>
      <button type="button" onclick={zurueck}>Noch jemanden beklauen</button>
    </div>
  {:else if baum && beute && karten && vorschau}
    <p class="leise">
      {baum.partien} Partien von <strong>{spieler}</strong> mit {FARBNAME[farbe]}.
      <button type="button" class="link" onclick={zurueck}>Andere Person oder Farbe</button>
    </p>

    <label class="feld">
      <span>Einstieg</span>
      <select bind:value={start}>
        {#each startOptionen as o (o.wert)}
          <option value={o.wert}>{o.text}</option>
        {/each}
      </select>
    </label>

    <div class="feld">
      <span>Welcher Zug, wenn {spieler} am Zug ist</span>
      <div class="umschalter" role="group" aria-label="Auswahl der Züge">
        {#each MODI as m (m.id)}
          <button type="button" class:aktiv={modus === m.id} onclick={() => (modus = m.id)}>{m.name}</button>
        {/each}
      </div>
      <small>Genommen wird, {MODI.find((m) => m.id === modus)!.text(spieler)}.</small>
    </div>

    <div class="regler">
      <label>
        <span>bis Zug <strong>{bisZug}</strong></span>
        <input type="range" min="3" max="20" bind:value={bisZug} />
      </label>
      <label>
        <span>ab <strong>{minPartien}</strong> {minPartien === 1 ? 'Partie' : 'Partien'}</span>
        <input type="range" min="1" max="20" bind:value={minPartien} />
      </label>
    </div>

    {#if beute.zuege.length || beute.startKette.length}
      <div class="baum" bind:this={baumElement}>
        {#if beute.startKette.length}
          <p class="einstieg">Ab {zugMitNummer(beute.startKette.at(-1)!.knoten.pfad)}, erreicht in {beute.partien} Partien</p>
        {/if}
        {#if beute.zuege.length}
          {@render zweig(beute.zuege)}
        {:else}
          <p class="leise">Danach gibt es keinen Zug, der oft genug vorkam. Senke die Mindestzahl.</p>
        {/if}
      </div>
      <p class="leise klein">
        Ein Klick auf einen Zug zeigt die Stellung auf dem Brett. Fett sind die Züge von {spieler}, die du lernst. Mit ← → gehst du durch die Linien, mit ↑ ↓ wechselst du die Variante.
      </p>
    {:else}
      <p class="leise">Mit dieser Mindestzahl bleibt keine Linie übrig. Senke sie oder lade mehr Partien.</p>
    {/if}

    <div class="bilanz">
      <div><strong>{vorschau.neu.length}</strong><span>neu</span></div>
      <div><strong>{vorschau.vorhanden}</strong><span>schon da</span></div>
      <div class:warn={vorschau.abweichend.length > 0}><strong>{vorschau.abweichend.length}</strong><span>abweichend</span></div>
    </div>
    {#if vorschau.abweichend.length}
      <details class="hinweise warn">
        <summary>
          In {vorschau.abweichend.length} {vorschau.abweichend.length === 1 ? 'Stellung spielst du' : 'Stellungen spielst du'} in diesem Repertoire etwas anderes. Das bleibt so. Ein neues Repertoire übernimmt alles.
        </summary>
        <ul>
          {#each vorschau.abweichend as a, i (i)}
            <li>{a.linie || 'Grundstellung'}: du {a.alt}, {spieler} {a.neu}</li>
          {/each}
        </ul>
        {#if vorschau.folgekarten}
          <p>{vorschau.folgekarten} Folgekarten dahinter werden deshalb nicht übernommen.</p>
        {/if}
      </details>
    {/if}

    <RepertoireZiel {farbe} bind:name={zielName} bind:wahl={ziel} bind:ordner={zielOrdner} />
    {#if fehler}<p class="meldung schlecht">{fehler}</p>{/if}
    <div class="knoepfe">
      <button type="button" class="primaer" disabled={!vorschau.neu.length && !vorschau.vorhanden} onclick={uebernehmen}>
        {vorschau.neu.length} {vorschau.neu.length === 1 ? 'Karte' : 'Karten'} übernehmen
      </button>
      <button type="button" onclick={pgnExport} title="Für eine Lichess-Studie oder ChessBase: ein Kapitel pro Eröffnung">↓ Als PGN</button>
      <button type="button" onclick={() => (studieOffen = !studieOffen)} aria-expanded={studieOffen}>→ Lichess-Studie</button>
    </div>
    {#if exportMeldung}<p class="meldung">{exportMeldung}</p>{/if}
    {#if studieOffen && beutePgn}
      {@const wurzel = beutePgn.wurzel}
      <LichessStudie wurzel={() => wurzel} titel={`Repertoire von ${spieler}`} {farbe} schliessen={() => (studieOffen = false)} />
    {/if}
  {:else}
    <p class="leise">
      Gib den Lichess-Namen von jemandem ein. Zugkraft lädt die Partien und baut daraus das Repertoire, das diese Person wirklich spielt.
    </p>
    <form
      onsubmit={(e) => {
        e.preventDefault()
        if (nameGueltig && tempo.length && !laedt) void laden()
      }}
    >
      <label class="feld">
        <span>Lichess-Name</span>
        <input type="text" bind:value={name} oninput={() => (fehler = null)} placeholder="etwa DrNykterstein" autocomplete="off" spellcheck="false" disabled={laedt} />
      </label>

      <div class="feld">
        <span>Repertoire mit</span>
        <div class="umschalter" role="group" aria-label="Farbe">
          {#each ['white', 'black'] as const as f (f)}
            <button type="button" class:aktiv={farbe === f} disabled={laedt} onclick={() => (farbe = f)}>{FARBNAME[f]}</button>
          {/each}
        </div>
      </div>

      <div class="feld">
        <span>Zeitkontrollen</span>
        <div class="tempi">
          {#each TEMPI as t (t.id)}
            <label><input type="checkbox" checked={tempo.includes(t.id)} disabled={laedt} onchange={() => tempoUmschalten(t.id)} /> {t.name}</label>
          {/each}
        </div>
      </div>

      <label class="feld">
        <span>Partien</span>
        <select bind:value={anzahl} disabled={laedt}>
          <option value={100}>die letzten 100</option>
          <option value={300}>die letzten 300</option>
          <option value={1000}>die letzten 1000</option>
        </select>
      </label>

      {#if laedt}
        <div class="fortschritt">
          <div class="spur"><div class="balken" style:width="{(100 * geladen) / anzahl}%"></div></div>
          <span>{geladen} von höchstens {anzahl} Partien geladen</span>
          <button type="button" onclick={() => abbruch?.abort()}>Abbrechen</button>
        </div>
      {:else}
        <button type="submit" class="primaer breit" disabled={!nameGueltig || !tempo.length}>Partien laden</button>
        {#if !anmeldung.token}
          <p class="leise klein">Ohne Anmeldung liefert Lichess etwa 20 Partien pro Sekunde, angemeldet geht es schneller.</p>
        {/if}
      {/if}
    </form>
    {#if fehler}<p class="meldung schlecht">{fehler}</p>{/if}
  {/if}
</section>

<style>
  .dieb {
    margin: 0.9rem 0;
    padding: 0.9rem;
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
  }
  .kopf {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.7rem;
  }
  h3 {
    margin: 0;
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
  }
  .schliessen {
    border: none;
    background: none;
    font-size: 1.2rem;
    line-height: 1;
    padding: 0.1rem 0.4rem;
    color: var(--text-leise);
  }
  .leise {
    color: var(--text-leise);
    font-size: 0.85rem;
    margin: 0.6rem 0;
  }
  .klein {
    font-size: 0.78rem;
  }
  .link {
    border: none;
    background: none;
    padding: 0;
    color: var(--akzent);
    font-size: inherit;
    text-decoration: underline;
  }
  .feld {
    display: block;
    margin: 0.7rem 0;
    font-size: 0.85rem;
    color: var(--text-leise);
  }
  .feld > span {
    display: block;
    margin-bottom: 0.3rem;
  }
  .feld small {
    display: block;
    margin-top: 0.3rem;
    font-size: 0.78rem;
  }
  input[type='text'],
  select {
    width: 100%;
    box-sizing: border-box;
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    color: var(--text);
    padding: 0.45rem 0.6rem;
    font: inherit;
    font-size: 0.88rem;
  }
  input[type='text']:focus {
    outline: none;
    border-color: var(--akzent);
  }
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
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--text-leise);
    padding: 0.3rem 0.5rem;
    font-size: 0.85rem;
  }
  .umschalter button.aktiv {
    background: var(--flaeche-hover);
    color: var(--text);
  }
  .tempi {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.9rem;
    color: var(--text);
  }
  .regler {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.8rem;
    margin: 0.7rem 0;
    font-size: 0.82rem;
    color: var(--text-leise);
  }
  .regler label span {
    display: block;
  }
  .regler strong {
    color: var(--text);
  }
  .regler input {
    width: 100%;
    accent-color: var(--akzent);
  }
  .breit {
    width: 100%;
  }
  .fortschritt {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.35rem 0.6rem;
    align-items: center;
    font-size: 0.82rem;
    color: var(--text-leise);
  }
  .spur {
    grid-column: 1 / -1;
    height: 6px;
    background: var(--grund);
    border-radius: 999px;
    overflow: hidden;
  }
  .balken {
    height: 100%;
    background: var(--akzent);
    transition: width 0.2s;
  }
  .baum {
    max-height: 18rem;
    overflow-y: auto;
    padding: 0.4rem 0.5rem;
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
  }
  .einstieg {
    margin: 0.2rem 0 0.3rem;
    font-size: 0.8rem;
    color: var(--text-leise);
  }
  .baum ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .baum ul ul {
    margin-left: 0.55rem;
    padding-left: 0.55rem;
    border-left: 1px solid var(--rand);
  }
  .zug {
    display: flex;
    justify-content: space-between;
    gap: 0.6rem;
    width: 100%;
    text-align: left;
    background: none;
    border: none;
    padding: 0.15rem 0.3rem;
    font-size: 0.85rem;
    color: var(--text-leise);
  }
  .zug:hover {
    background: var(--flaeche-hover);
  }
  .zug.aktiv {
    background: var(--flaeche-hover);
    outline: 1px solid var(--akzent);
  }
  .zug.eigen {
    color: var(--text);
    font-weight: 600;
  }
  .zug.eigen .san {
    color: var(--akzent);
  }
  .info {
    font-weight: 400;
    font-size: 0.75rem;
    color: var(--text-sehr-leise);
    white-space: nowrap;
  }
  .bilanz {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.4rem;
    margin: 0.9rem 0 0.6rem;
  }
  .bilanz div {
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    padding: 0.45rem 0.6rem;
  }
  .bilanz strong {
    display: block;
    font-size: 1.15rem;
  }
  .bilanz span {
    font-size: 0.75rem;
    color: var(--text-leise);
  }
  .bilanz .warn strong,
  .hinweise.warn summary {
    color: #fbbf24;
  }
  .hinweise {
    margin: 0.5rem 0;
    font-size: 0.82rem;
    color: var(--text-leise);
  }
  .hinweise summary {
    cursor: pointer;
  }
  .hinweise ul {
    margin: 0.35rem 0;
    padding-left: 1.1rem;
    font-size: 0.8rem;
  }
  .knoepfe {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.8rem;
  }
  .meldung {
    font-size: 0.88rem;
    margin: 0.7rem 0 0;
  }
  .meldung.gut {
    color: var(--gut);
  }
  .meldung.schlecht {
    color: var(--schlecht);
  }
</style>

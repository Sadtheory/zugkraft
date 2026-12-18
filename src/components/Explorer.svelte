<!--
  Zeigt für eine Stellung die häufigsten Züge aus dem Lichess Opening Explorer
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { explorer, type ExplorerAntwort } from '../lichess/api'
  import { anmeldung } from '../lichess/anmeldung.svelte'

  interface Props {
    fen: string
    /** spielt einen Zug auf dem Brett, etwa nach einem Klick in die Liste */
    zugSpielen?: (san: string) => void
    /** true, solange Züge nicht gespielt werden dürfen, etwa im Training */
    gesperrt?: boolean
    /** die angezeigten Züge der aktuellen Stellung mit ihrem Anteil, etwa für die Pfeiltasten */
    zuege?: { san: string; anteil: number }[]
  }

  let { fen, zugSpielen, gesperrt = false, zuege = $bindable([]) }: Props = $props()

  let datenbank = $state<'lichess' | 'masters'>('lichess')
  let daten = $state<ExplorerAntwort | null>(null)
  let fehler = $state<string | null>(null)

  // Neu abfragen, sobald sich Stellung, Datenbank oder Anmeldung ändert
  $effect(() => {
    const token = anmeldung.token
    const stellung = fen
    const db = datenbank
    daten = null
    fehler = null
    if (!token) return

    let abgebrochen = false
    explorer(stellung, db, token)
      .then((antwort) => {
        if (!abgebrochen) daten = antwort
      })
      .catch((f) => {
        if (!abgebrochen) fehler = (f as Error).message
      })
    return () => (abgebrochen = true)
  })

  // Die angezeigten Züge nach außen geben, solange sie zur Stellung passen
  $effect(() => {
    if (!daten) {
      zuege = []
      return
    }
    const gesamt = daten.moves.reduce((summe, z) => summe + z.white + z.draws + z.black, 0)
    zuege = daten.moves.slice(0, 10).map((z) => ({ san: z.san, anteil: anteil(z.white + z.draws + z.black, gesamt) }))
  })

  function anteil(n: number, gesamt: number): number {
    return gesamt ? (100 * n) / gesamt : 0
  }

  function kurz(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Mio.`
    if (n >= 10_000) return `${Math.round(n / 1000).toLocaleString('de-DE')} Tsd.`
    return n.toLocaleString('de-DE')
  }
</script>

<section>
  <div class="kopf">
    <h2>Häufigste Züge</h2>
    <div class="umschalter" role="group" aria-label="Datenbank">
      <button type="button" class:aktiv={datenbank === 'lichess'} onclick={() => (datenbank = 'lichess')}>Lichess</button>
      <button type="button" class:aktiv={datenbank === 'masters'} onclick={() => (datenbank = 'masters')}>Meister</button>
    </div>
  </div>

  {#if !anmeldung.token}
    <p class="leise">Melde dich mit Lichess an, um die häufigsten Züge in jeder Stellung zu sehen.</p>
  {:else if fehler}
    <p class="fehler">Opening Explorer nicht erreichbar: {fehler}</p>
  {:else if !daten}
    <p class="leise">Lade …</p>
  {:else}
    {#if daten.opening}
      <p class="eroeffnung"><span class="eco">{daten.opening.eco}</span>{daten.opening.name}</p>
    {/if}
    {#if daten.moves.length === 0}
      <p class="leise">Keine Partien in dieser Stellung.</p>
    {:else}
      <ul class="zuege">
        {#each daten.moves.slice(0, 10) as zug (zug.uci)}
          {@const gesamt = zug.white + zug.draws + zug.black}
          <li>
            <button
              type="button"
              class="zeile"
              onclick={() => zugSpielen?.(zug.san)}
              disabled={gesperrt || !zugSpielen}
              title={gesperrt ? 'Während des Trainings gesperrt' : `${zug.san} auf dem Brett spielen`}
            >
            <span class="san">{zug.san}</span>
            <span class="anzahl">{kurz(gesamt)}</span>
            <span class="balken" title="Weiß {Math.round(anteil(zug.white, gesamt))} %, Remis {Math.round(anteil(zug.draws, gesamt))} %, Schwarz {Math.round(anteil(zug.black, gesamt))} %">
              <span class="w" style:width="{anteil(zug.white, gesamt)}%">{anteil(zug.white, gesamt) >= 15 ? `${Math.round(anteil(zug.white, gesamt))}%` : ''}</span>
              <span class="d" style:width="{anteil(zug.draws, gesamt)}%">{anteil(zug.draws, gesamt) >= 15 ? `${Math.round(anteil(zug.draws, gesamt))}%` : ''}</span>
              <span class="b" style:width="{anteil(zug.black, gesamt)}%">{anteil(zug.black, gesamt) >= 15 ? `${Math.round(anteil(zug.black, gesamt))}%` : ''}</span>
            </span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

<style>
  .kopf {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.8rem;
  }
  h2 {
    margin: 0;
    font-size: 0.78rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
  }
  .umschalter {
    display: flex;
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 999px;
    padding: 2px;
  }
  .umschalter button {
    border: none;
    background: transparent;
    border-radius: 999px;
    padding: 0.2rem 0.75rem;
    font-size: 0.85rem;
    color: var(--text-leise);
  }
  .umschalter button.aktiv {
    background: var(--flaeche-hover);
    color: var(--text);
  }
  .leise {
    color: var(--text-leise);
  }
  .fehler {
    color: var(--schlecht);
  }
  .eroeffnung {
    font-weight: 600;
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
  }
  .eco {
    font-size: 0.75rem;
    padding: 0.05rem 0.4rem;
    border-radius: 4px;
    background: var(--akzent-dunkel);
    color: var(--text);
  }
  .zuege {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .zeile {
    width: 100%;
    display: grid;
    grid-template-columns: 3.2rem 4.6rem 1fr;
    align-items: center;
    gap: 0.5rem;
    padding: 0.35rem 0.4rem;
    border: 1px solid transparent;
    border-radius: 6px;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }
  .zeile:hover:not(:disabled) {
    background: var(--flaeche-hoch);
    border-color: var(--rand);
  }
  .zeile:disabled {
    cursor: default;
    opacity: 1;
  }
  .san {
    font-weight: 600;
  }
  .anzahl {
    color: var(--text-leise);
    font-size: 0.85rem;
    text-align: right;
  }
  .balken {
    display: flex;
    height: 18px;
    border-radius: 4px;
    overflow: hidden;
    font-size: 0.7rem;
    line-height: 18px;
    font-weight: 600;
  }
  .balken span {
    text-align: center;
    overflow: hidden;
  }
  .w {
    background: #e7e9ef;
    color: #1b2030;
  }
  .d {
    background: #59617a;
    color: #e7e9ef;
  }
  .b {
    background: #0a0c10;
    color: #c3cbdc;
  }
</style>

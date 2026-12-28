<!--
  Analyse von Stockfish unter dem Brett: Bewertungsbalken und die drei besten Linien.
  Ein Klick auf eine Linie spielt ihren ersten Zug.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { t } from '../sprache/sprache.svelte'
  import type Schachbrett from './Schachbrett.svelte'
  import { bewertungText, engine, MAX_TIEFE, weissAnteil, type EngineLinie } from '../engine/stockfish.svelte'

  interface Props {
    brett: ReturnType<typeof Schachbrett> | null
    /** true im Training: keine Züge spielen, keine Hilfe anzeigen */
    gesperrt: boolean
  }

  let { brett, gesperrt }: Props = $props()

  const beste = $derived(engine.linien[0])

  // Pfeil für den besten Zug, nur solange die Engine läuft
  $effect(() => {
    if (engine.an && !gesperrt && beste && engine.fen) brett?.zeigeEnginePfeil(beste.uci, engine.fen)
    else brett?.zeigeEnginePfeil(null, '')
  })

  /** Züge mit Nummern ab der analysierten Stellung, etwa "12... Nc6 13. Bb5" */
  function linieText(linie: EngineLinie): string {
    if (!engine.fen) return ''
    const [, amZug, , , , nummer] = engine.fen.split(' ')
    let zug = Number(nummer) || 1
    let weiss = amZug === 'w'
    return linie.zuege
      .map((san, i) => {
        let text = san
        if (weiss) text = `${zug}. ${san}`
        else if (i === 0) text = `${zug}... ${san}`
        if (!weiss) zug++
        weiss = !weiss
        return text
      })
      .join(' ')
  }

  function spielen(linie: EngineLinie) {
    if (!gesperrt && linie.zuege[0]) brett?.spieleZug(linie.zuege[0])
  }
</script>

{#if engine.an}
  <section class="engine" aria-label={t('Stockfish-Analyse', 'Stockfish analysis')}>
    {#if gesperrt}
      <p class="hinweis">{t('Während des Trainings pausiert, damit sie dir nichts verrät.', 'Paused during training so it gives nothing away.')}</p>
    {:else if engine.zustand === 'fehler'}
      <p class="hinweis schlecht">{engine.fehler}</p>
    {:else if engine.zustand === 'laedt' || !engine.fen}
      <p class="hinweis">{t('Stockfish 19 wird geladen …', 'Loading Stockfish 19 …')}</p>
    {:else if engine.partieVorbei}
      <p class="hinweis">{t('Die Partie ist vorbei, hier gibt es nichts mehr zu rechnen.', 'The game is over, there is nothing left to calculate.')}</p>
    {:else if !engine.linien.length}
      <p class="hinweis">{t('Stockfish rechnet …', 'Stockfish is thinking …')}</p>
    {:else}
      <div class="kopf">
        <strong class="wert" class:weiss={weissAnteil(beste?.bewertung) >= 0.5}>{beste ? bewertungText(beste.bewertung) : ''}</strong>
        <span class="balken" title={t('Gewinnchancen aus Sicht von Weiß', 'Winning chances from White’s view')}>
          <span class="weissteil" style:width="{weissAnteil(beste?.bewertung) * 100}%"></span>
        </span>
        <span class="tiefe" title={t('Suchtiefe in Halbzügen', 'Search depth in plies')}>{t('Tiefe', 'Depth')} {engine.tiefe}{engine.tiefe < MAX_TIEFE ? '' : ' ✓'}</span>
      </div>
      <ul>
        {#each engine.linien as linie, i (i)}
          <li>
            <button type="button" onclick={() => spielen(linie)} title={t(`${linie.zuege[0]} auf dem Brett spielen`, `Play ${linie.zuege[0]} on the board`)}>
              <span class="eval">{bewertungText(linie.bewertung)}</span>
              <span class="zuege">{linieText(linie)}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .engine {
    width: 100%;
    margin-top: -0.4rem;
    padding: 0.55rem 0.7rem;
    background: var(--flaeche);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    box-sizing: border-box;
  }
  .hinweis {
    margin: 0;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .hinweis.schlecht {
    color: var(--schlecht);
  }
  .kopf {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-bottom: 0.35rem;
  }
  .wert {
    min-width: 3.6rem;
    font-size: 1rem;
    font-variant-numeric: tabular-nums;
    color: var(--text-leise);
  }
  .wert.weiss {
    color: var(--text);
  }
  .balken {
    flex: 1;
    height: 8px;
    border-radius: 999px;
    background: #0a0c10;
    border: 1px solid var(--rand);
    overflow: hidden;
  }
  .weissteil {
    display: block;
    height: 100%;
    background: #e7e9ef;
    transition: width 0.3s;
  }
  .tiefe {
    font-size: var(--schrift-klein);
    color: var(--text-sehr-leise);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li button {
    width: 100%;
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    padding: 0.2rem 0.35rem;
    border: 1px solid transparent;
    border-radius: 6px;
    background: none;
    color: var(--text-leise);
    font: inherit;
    font-size: var(--schrift-neben);
    text-align: left;
  }
  li button:hover {
    background: var(--flaeche-hoch);
    border-color: var(--rand);
    color: var(--text);
  }
  .eval {
    flex: none;
    min-width: 3.3rem;
    font-weight: 600;
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }
  .zuege {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>

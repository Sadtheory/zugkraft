<!--
  Ein Zweig im Repertoirebaum. Züge ohne Abzweigung stehen in einer Zeile,
  bei einer Abzweigung folgen die Varianten eingerückt darunter.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { t } from '../sprache/sprache.svelte'
  import BaumZweig from './BaumZweig.svelte'
  import type { Knoten } from '../repertoire/baum'

  interface Props {
    knoten: Knoten
    /** Pfad der Stellung auf dem Brett, mit Leerzeichen verbunden */
    aktiv: string
    jetzt: Date
    waehlen: (pfad: string[]) => void
  }

  let { knoten, aktiv, jetzt, waehlen }: Props = $props()

  // Ketten ohne Abzweigung zu einer Zeile zusammenfassen
  const kette = $derived.by(() => {
    const liste = [knoten]
    let k = knoten
    while (k.kinder.length === 1) {
      k = k.kinder[0]
      liste.push(k)
    }
    return liste
  })
  const ende = $derived(kette[kette.length - 1])

  function nummer(k: Knoten, ersterInZeile: boolean): string {
    const i = k.pfad.length - 1
    const n = Math.floor(i / 2) + 1
    if (i % 2 === 0) return `${n}.`
    return ersterInZeile ? `${n}...` : ''
  }

  function faellig(k: Knoten): boolean {
    return !!k.karte && new Date(k.karte.fsrs.due) <= jetzt
  }
</script>

<div class="zeile">
  {#each kette as k, j (k.pfad.join(' '))}
    {@const schluessel = k.pfad.join(' ')}
    <button
      type="button"
      class="zug"
      class:eigen={k.eigener}
      class:aktiv={schluessel === aktiv}
      class:imPfad={aktiv.startsWith(schluessel + ' ')}
      title={k.eigener ? t('Dein Zug, als Lernkarte gespeichert', 'Your move, saved as a card') : t('Zug des Gegners', 'Opponent move')}
      onclick={() => waehlen(k.pfad)}
    >
      {#if nummer(k, j === 0)}<span class="nr">{nummer(k, j === 0)}</span>{/if}{k.san}{#if faellig(k)}<span class="punkt" title={t('fällig', 'due')}></span>{/if}
    </button>
  {/each}
</div>

{#if ende.kinder.length > 1}
  <ul class="varianten">
    {#each ende.kinder as kind (kind.san)}
      <li><BaumZweig knoten={kind} {aktiv} {jetzt} {waehlen} /></li>
    {/each}
  </ul>
{/if}

<style>
  .zeile {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.15rem;
    padding: 0.15rem 0;
  }
  .zug {
    background: none;
    border: 1px solid transparent;
    border-radius: 5px;
    padding: 0.05rem 0.3rem;
    color: var(--text-leise);
    font-variant-numeric: tabular-nums;
    font-size: var(--schrift-text);
  }
  .zug:hover:not(:disabled) {
    background: var(--flaeche-hover);
    border-color: transparent;
    color: var(--text);
  }
  .zug.eigen {
    color: var(--text);
    font-weight: 600;
  }
  .zug.imPfad {
    color: var(--akzent);
  }
  .zug.aktiv {
    background: var(--akzent-dunkel);
    border-color: var(--akzent);
    color: var(--text);
  }
  .nr {
    color: var(--text-sehr-leise);
    font-weight: 400;
    margin-right: 0.2rem;
  }
  .punkt {
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--akzent);
    margin-left: 0.25rem;
    vertical-align: middle;
  }
  .varianten {
    list-style: none;
    margin: 0.1rem 0 0.2rem 0.35rem;
    padding-left: 0.75rem;
    border-left: 1px solid var(--rand);
  }
</style>

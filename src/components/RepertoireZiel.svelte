<!--
  Auswahl, in welches Repertoire übernommene Karten kommen: ein neues oder ein vorhandenes derselben Farbe.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts" module>
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import type { Farbe } from '../repertoire/typen'

  /** "neu" oder die ID eines vorhandenen Repertoires */
  export type Zielwahl = string

  /** Liefert die ID des Ziel-Repertoires und legt ein neues bei Bedarf an */
  export async function zielRepertoire(wahl: Zielwahl, name: string, farbe: Farbe): Promise<string> {
    if (wahl !== 'neu' && bibliothek.repertoires.some((r) => r.id === wahl)) return wahl
    return (await bibliothek.anlegen(name, farbe)).id
  }
</script>

<script lang="ts">
  interface Props {
    farbe: Farbe
    /** Name für ein neues Repertoire */
    name: string
    wahl: Zielwahl
  }

  let { farbe, name = $bindable(), wahl = $bindable() }: Props = $props()

  const passende = $derived(bibliothek.repertoires.filter((r) => r.farbe === farbe))
  const ordnerName = (id: string | null) => bibliothek.mappen.find((m) => m.id === id)?.name

  // Gibt es das gewählte Repertoire nicht mehr oder passt die Farbe nicht, gilt wieder "neu"
  $effect(() => {
    if (wahl !== 'neu' && !passende.some((r) => r.id === wahl)) wahl = 'neu'
  })
</script>

<div class="ziel">
  <label>
    <span>Übernehmen in</span>
    <select bind:value={wahl}>
      <option value="neu">Neues Repertoire</option>
      {#each passende as r (r.id)}
        <option value={r.id}>{ordnerName(r.mappeId) ? `${ordnerName(r.mappeId)} / ` : ''}{r.name}</option>
      {/each}
    </select>
  </label>
  {#if wahl === 'neu'}
    <label>
      <span>Name</span>
      <input type="text" bind:value={name} maxlength="80" />
    </label>
  {/if}
</div>

<style>
  .ziel {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
    margin: 0.5rem 0;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    flex: 1 1 12rem;
    font-size: 0.8rem;
    color: var(--text-leise);
  }
  select,
  input {
    font: inherit;
    font-size: 0.9rem;
    color: var(--text);
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 6px;
    padding: 0.35rem 0.5rem;
  }
</style>

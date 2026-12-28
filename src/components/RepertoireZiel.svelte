<!--
  Auswahl, in welches Repertoire übernommene Karten kommen: ein neues oder ein vorhandenes derselben Farbe.
  Ein neues Repertoire kommt in einen Ordner, von Haus aus in den festen Ordner seiner Farbe.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts" module>
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import type { Farbe } from '../repertoire/typen'

  /** "neu" oder die ID eines vorhandenen Repertoires */
  export type Zielwahl = string

  /** Liefert die ID des Ziel-Repertoires und legt ein neues bei Bedarf an */
  export async function zielRepertoire(wahl: Zielwahl, name: string, farbe: Farbe, ordner?: string): Promise<string> {
    if (wahl !== 'neu' && bibliothek.repertoires.some((r) => r.id === wahl)) return wahl
    // Ohne Angabe kommt ein neues Repertoire in den Ordner seiner Farbe
    const mappeId = ordner === undefined ? (bibliothek.farbOrdner(farbe)?.id ?? null) : ordner || null
    return (await bibliothek.anlegen(name, farbe, mappeId)).id
  }
</script>

<script lang="ts">
  import { nameAnzeige, t } from '../sprache/sprache.svelte'
  interface Props {
    farbe: Farbe
    /** Name für ein neues Repertoire */
    name: string
    wahl: Zielwahl
    /** Ordner für ein neues Repertoire, "" für keinen */
    ordner?: string
  }

  let { farbe, name = $bindable(), wahl = $bindable(), ordner = $bindable() }: Props = $props()

  const passende = $derived(bibliothek.repertoires.filter((r) => r.farbe === farbe))
  /** hat man selbst einen Ordner gewählt? Dann bleibt er, sonst folgt er der Farbe */
  let selbstGewaehlt = $state(false)
  $effect(() => {
    const fest = bibliothek.mappen.find((m) => m.id === ordner)
    const vorschlag = bibliothek.farbOrdner(farbe)?.id ?? ''
    // Wechselt die Farbe, wechselt auch ein fester Ordner mit
    if (!selbstGewaehlt || (fest?.farbe && fest.farbe !== farbe)) ordner = vorschlag
  })
  /** Vorhandene Repertoires der Farbe, nach Ordnern gruppiert */
  const gruppen = $derived(
    [...bibliothek.mappen.map((m) => ({ name: m.name, reps: passende.filter((r) => r.mappeId === m.id) })),
      { name: t('Ohne Ordner', 'No folder'), reps: passende.filter((r) => !bibliothek.mappen.some((m) => m.id === r.mappeId)) }].filter((g) => g.reps.length),
  )


  // Gibt es das gewählte Repertoire nicht mehr oder passt die Farbe nicht, gilt wieder "neu"
  $effect(() => {
    if (wahl !== 'neu' && !passende.some((r) => r.id === wahl)) wahl = 'neu'
  })
</script>

<div class="ziel">
  <label>
    <span>{t('Übernehmen in', 'Add to')}</span>
    <select bind:value={wahl}>
      <option value="neu">{t('Neues Repertoire', 'New repertoire')}</option>
      {#each gruppen as g (g.name)}
        <optgroup label={nameAnzeige(g.name)}>
          {#each g.reps as r (r.id)}<option value={r.id}>{nameAnzeige(r.name)}</option>{/each}
        </optgroup>
      {/each}
    </select>
  </label>
  {#if wahl === 'neu'}
    <label>
      <span>{t('Name', 'Name')}</span>
      <input type="text" bind:value={name} maxlength="80" />
    </label>
    <label>
      <span>{t('Im Ordner', 'In folder')}</span>
      <select bind:value={ordner} onchange={() => (selbstGewaehlt = true)}>
        {#each bibliothek.mappen as m (m.id)}<option value={m.id}>{nameAnzeige(m.name)}</option>{/each}
        <option value="">{t('Kein Ordner', 'No folder')}</option>
      </select>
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
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  select,
  input {
    font: inherit;
    font-size: var(--schrift-text);
    color: var(--text);
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 6px;
    padding: 0.35rem 0.5rem;
  }
</style>

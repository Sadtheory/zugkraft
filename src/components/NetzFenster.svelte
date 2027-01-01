<!--
  Großes Fenster für das Liniennetz. Escape, × und die Wahl eines Halts schließen es.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)
-->
<script lang="ts">
  import { onMount, type Snippet } from 'svelte'
  import { t } from '../sprache/sprache.svelte'

  interface Props {
    titel: string
    schliessen: () => void
    children: Snippet
  }

  let { titel, schliessen, children }: Props = $props()

  let fenster: HTMLDialogElement
  // Der Inhalt kommt erst ins offene Fenster, sonst kennt das Netz seine Breite noch nicht
  let offen = $state(false)
  onMount(() => {
    fenster.showModal()
    offen = true
  })
</script>

<!-- Tasten bleiben im Fenster, sonst blättern die Pfeile dahinter auf dem Brett -->
<dialog bind:this={fenster} aria-labelledby="netzfenster-titel" onclose={schliessen} onkeydown={(e) => e.stopPropagation()}>
  <header>
    <h2 id="netzfenster-titel">{titel}</h2>
    <button type="button" onclick={() => fenster.close()}>× {t('Schließen', 'Close')}</button>
  </header>
  <div class="inhalt">{#if offen}{@render children()}{/if}</div>
</dialog>

<style>
  dialog[open] {
    display: flex;
    flex-direction: column;
  }
  dialog {
    width: min(96vw, 100rem);
    height: 94vh;
    height: 94dvh;
    max-width: none;
    max-height: none;
    padding: 0;
    color: var(--text);
    background: var(--flaeche);
    border: 1px solid var(--rand);
    border-radius: var(--radius);
    box-shadow: var(--schatten);
  }
  dialog::backdrop {
    background: rgba(5, 8, 14, 0.6);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.8rem 1.1rem;
    border-bottom: 1px solid var(--rand);
  }
  h2 {
    margin: 0;
    min-width: 0;
    font-size: var(--schrift-text);
    overflow-wrap: anywhere;
  }
  header button {
    flex: none;
  }
  .inhalt {
    flex: 1;
    min-height: 0;
    padding: 1rem 1.1rem;
    overflow-y: auto;
  }
</style>

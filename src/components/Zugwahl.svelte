<!--
  Fenster zur Zugauswahl: Gibt es beim Vorwärtsgehen zwei oder mehr Fortsetzungen,
  wählt man hier eine aus. Pfeil hoch und runter wechseln, Enter oder Pfeil rechts
  bestätigen, Escape oder Pfeil links schließen. Ein Mausklick geht auch.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts" module>
  export interface Fortsetzung {
    san: string
    /** Zug mit Nummer, etwa "3... Nc6" */
    text: string
    /** woher der Zug kommt, etwa "Repertoire Weiß" oder "Partie" */
    quellen: string[]
  }
</script>

<script lang="ts">
  import { t } from '../sprache/sprache.svelte'
  interface Props {
    zuege: Fortsetzung[]
    waehlen: (san: string) => void
    schliessen: () => void
  }

  let { zuege, waehlen, schliessen }: Props = $props()

  let index = $state(0)
  let liste = $state<HTMLElement | null>(null)

  // Die gewählte Zeile bleibt im sichtbaren Bereich
  $effect(() => {
    liste?.children[index]?.scrollIntoView({ block: 'nearest' })
  })

  /**
   * Die Maus wählt nur, wenn sie wirklich bewegt wird. Öffnet sich das Fenster unter
   * einem ruhenden Zeiger, schickt der Browser trotzdem Mausereignisse, und sonst wäre
   * plötzlich eine andere Zeile gewählt als die erste.
   */
  let mausStart: { x: number; y: number } | null = null
  function maus(e: MouseEvent, i: number) {
    if (!mausStart) {
      mausStart = { x: e.clientX, y: e.clientY }
      return
    }
    if (e.clientX !== mausStart.x || e.clientY !== mausStart.y) index = i
  }

  /** Tastatur gilt für das ganze Fenster, solange es offen ist */
  function taste(e: KeyboardEvent) {
    const n = zuege.length
    let behandelt = true
    if (e.key === 'ArrowDown') index = (index + 1) % n
    else if (e.key === 'ArrowUp') index = (index - 1 + n) % n
    else if (e.key === 'Enter' || e.key === 'ArrowRight' || e.key === ' ') waehlen(zuege[index].san)
    else if (e.key === 'Escape' || e.key === 'ArrowLeft') schliessen()
    else if (/^[1-9]$/.test(e.key) && Number(e.key) <= n) waehlen(zuege[Number(e.key) - 1].san)
    else behandelt = false
    if (behandelt) {
      e.preventDefault()
      e.stopPropagation()
    }
  }
</script>

<svelte:window onkeydowncapture={taste} />

<!-- Klick auf den Hintergrund schließt, die Tastatur läuft über das Fenster -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="hintergrund" onclick={schliessen}>
  <div class="fenster" role="dialog" aria-modal="true" aria-labelledby="zugwahl-titel" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <h3 id="zugwahl-titel">{t('Welcher Zug?', 'Which move?')}</h3>
    <ul bind:this={liste} role="listbox" aria-label={t('Fortsetzungen', 'Continuations')}>
      {#each zuege as z, i (z.san)}
        <li role="option" aria-selected={i === index}>
          <button type="button" class:aktiv={i === index} onclick={() => waehlen(z.san)} onmousemove={(e) => maus(e, i)}>
            <span class="nummer">{i + 1}</span>
            <span class="san">{z.text}</span>
            <span class="quelle">{z.quellen.join(' · ')}</span>
          </button>
        </li>
      {/each}
    </ul>
    <p class="hilfe">{t('↑ ↓ wählen · Enter bestätigen · Esc abbrechen', '↑ ↓ choose · Enter confirm · Esc cancel')}</p>
  </div>
</div>

<style>
  .hintergrund {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    place-items: center;
    background: rgba(5, 8, 14, 0.55);
    animation: einblenden 0.12s ease-out;
  }
  .fenster {
    width: min(92vw, 340px);
    padding: 0.9rem;
    background: var(--flaeche);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    box-shadow: var(--schatten);
    outline: none;
  }
  h3 {
    margin: 0 0 0.6rem;
    font-size: var(--schrift-klein);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: 50vh;
    overflow-y: auto;
  }
  button {
    display: grid;
    grid-template-columns: 1.3rem auto 1fr;
    align-items: center;
    gap: 0.6rem;
    width: 100%;
    text-align: left;
    padding: 0.45rem 0.55rem;
    border: 1px solid transparent;
    background: none;
  }
  button.aktiv {
    background: var(--flaeche-hover);
    border-color: var(--akzent);
  }
  .nummer {
    font-size: var(--schrift-klein);
    color: var(--text-sehr-leise);
  }
  .san {
    font-weight: 600;
  }
  .quelle {
    justify-self: end;
    font-size: var(--schrift-klein);
    color: var(--text-leise);
  }
  .hilfe {
    margin: 0.6rem 0 0;
    font-size: var(--schrift-klein);
    color: var(--text-sehr-leise);
    text-align: center;
  }
  @keyframes einblenden {
    from {
      opacity: 0;
    }
  }
</style>

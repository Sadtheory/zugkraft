<!--
  Zeigt für eine Stellung die häufigsten Züge aus dem Lichess Opening Explorer
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { explorer, type ExplorerAntwort } from '../lichess/api'
  import { anmeldung } from '../lichess/anmeldung.svelte'

  interface Props {
    fen: string
  }

  let { fen }: Props = $props()

  let daten = $state<ExplorerAntwort | null>(null)
  let fehler = $state<string | null>(null)

  // Neu abfragen, sobald sich Stellung oder Anmeldung ändert
  $effect(() => {
    const token = anmeldung.token
    const stellung = fen
    daten = null
    fehler = null
    if (!token) return

    let abgebrochen = false
    explorer(stellung, 'lichess', token)
      .then((antwort) => {
        if (!abgebrochen) daten = antwort
      })
      .catch((f) => {
        if (!abgebrochen) fehler = (f as Error).message
      })
    return () => (abgebrochen = true)
  })

  function anteil(n: number, gesamt: number): string {
    return gesamt ? `${Math.round((100 * n) / gesamt)} %` : ''
  }
</script>

<section class="explorer">
  <h2>Opening Explorer</h2>
  {#if !anmeldung.token}
    <p>Melde dich mit Lichess an, um die häufigsten Antworten aus dem Opening Explorer zu sehen.</p>
  {:else if fehler}
    <p class="fehler">Opening Explorer nicht erreichbar: {fehler}</p>
  {:else if !daten}
    <p>Lade …</p>
  {:else}
    {#if daten.opening}
      <p class="eroeffnung">{daten.opening.eco} {daten.opening.name}</p>
    {/if}
    {#if daten.moves.length === 0}
      <p>Keine Partien in dieser Stellung.</p>
    {:else}
      <table>
        <thead>
          <tr><th>Zug</th><th>Partien</th><th>Weiß</th><th>Remis</th><th>Schwarz</th></tr>
        </thead>
        <tbody>
          {#each daten.moves.slice(0, 8) as zug (zug.uci)}
            {@const gesamt = zug.white + zug.draws + zug.black}
            <tr>
              <td>{zug.san}</td>
              <td>{gesamt.toLocaleString('de-DE')}</td>
              <td>{anteil(zug.white, gesamt)}</td>
              <td>{anteil(zug.draws, gesamt)}</td>
              <td>{anteil(zug.black, gesamt)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/if}
</section>

<style>
  h2 {
    margin-top: 0;
    font-size: 1.1rem;
  }
  .eroeffnung {
    font-weight: 600;
  }
  .fehler {
    color: #a33;
  }
  table {
    border-collapse: collapse;
    width: 100%;
  }
  th,
  td {
    text-align: left;
    padding: 0.2rem 0.5rem;
    border-bottom: 1px solid #ddd5c8;
  }
</style>

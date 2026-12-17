<!--
  Hauptkomponente: Kopfzeile mit Lichess-Login, Brett und Explorer
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import Schachbrett from './components/Schachbrett.svelte'
  import Explorer from './components/Explorer.svelte'
  import TheorieAnalyse from './components/TheorieAnalyse.svelte'
  import type { Vorgabe } from './components/Schachbrett.svelte'
  import { anmeldung } from './lichess/anmeldung.svelte'

  const STARTSTELLUNG = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  let fen = $state(STARTSTELLUNG)
  let vorgabe = $state<Vorgabe | null>(null)

  // Eine Stellung aus der Analyse auf das Brett legen, der Explorer folgt mit
  function zeigeStellung(neu: Vorgabe) {
    vorgabe = neu
    fen = neu.fen
  }

  void anmeldung.starten()
</script>

<header class="kopf">
  <h1>Zugkraft</h1>
  {#if anmeldung.benutzer}
    <span>Angemeldet als {anmeldung.benutzer}</span>
    <button type="button" onclick={() => anmeldung.abmelden()}>Abmelden</button>
  {:else}
    <button type="button" onclick={() => anmeldung.anmelden()}>Mit Lichess anmelden</button>
  {/if}
</header>

{#if anmeldung.fehler}
  <p class="fehler">{anmeldung.fehler}</p>
{/if}

<main class="inhalt">
  <div class="brettspalte">
    <Schachbrett {vorgabe} nachZug={(_zug, neueFen) => (fen = neueFen)} />
  </div>
  <aside class="seitenleiste">
    <TheorieAnalyse {zeigeStellung} />
    <Explorer {fen} />
  </aside>
</main>

<style>
  .kopf {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.75rem 1.5rem;
    background: #2f2a24;
    color: #f4f1ec;
  }
  .kopf h1 {
    margin: 0 auto 0 0;
    font-size: 1.4rem;
  }
  .inhalt {
    display: flex;
    flex-wrap: wrap;
    gap: 1.5rem;
    padding: 1.5rem;
  }
  .brettspalte {
    align-self: flex-start;
    position: sticky;
    top: 1rem;
  }
  .seitenleiste {
    flex: 1;
    min-width: 240px;
    overflow-wrap: anywhere;
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
  }
  .fehler {
    color: #a33;
    padding: 0 1.5rem;
  }
</style>

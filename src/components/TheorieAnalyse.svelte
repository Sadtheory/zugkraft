<!--
  Wertet nach dem Lichess-Login die eigenen Partien gegen die Meistertheorie aus
  und zeigt Stärken, Schwächen und wiederkehrende Fehler
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { partien } from '../lichess/api'
  import { anmeldung } from '../lichess/anmeldung.svelte'
  import { analysierePartien, type Fortschritt } from '../analyse/partieAnalyse'
  import { anzahlAnfragen } from '../analyse/theorie'
  import { erstelleRueckmeldung, type Rueckmeldung, type WiederkehrenderFehler } from '../analyse/rueckmeldung'
  import type { Vorgabe } from './Schachbrett.svelte'

  interface Props {
    /** zeigt eine Stellung mit Pfeilen auf dem großen Brett */
    zeigeStellung: (vorgabe: Vorgabe) => void
  }

  let { zeigeStellung }: Props = $props()

  let anzahl = $state(30)
  let laeuft = $state(false)
  let fortschritt = $state<Fortschritt | null>(null)
  let anfragen = $state(0)
  let fehler = $state<string | null>(null)
  let rueckmeldung = $state<Rueckmeldung | null>(null)
  let automatischGestartet = false

  async function starten() {
    const { token, benutzerId } = anmeldung
    if (!token || !benutzerId || laeuft) return
    laeuft = true
    fehler = null
    rueckmeldung = null
    try {
      const liste = await partien(benutzerId, anzahl, token)
      const ergebnisse = await analysierePartien(liste, benutzerId, token, (f) => {
        fortschritt = f
        anfragen = anzahlAnfragen()
      })
      rueckmeldung = erstelleRueckmeldung(ergebnisse)
    } catch (f) {
      fehler = (f as Error).message
    } finally {
      laeuft = false
      fortschritt = null
    }
  }

  // Sobald die Verbindung zu Lichess steht, einmal automatisch auswerten
  $effect(() => {
    if (anmeldung.benutzerId && !automatischGestartet) {
      automatischGestartet = true
      void starten()
    }
  })

  function zeigeFehler(f: WiederkehrenderFehler) {
    zeigeStellung({
      fen: f.fen,
      orientierung: f.farbe,
      pfeile: [
        ...(f.theorie[0] ? [{ san: f.theorie[0], farbe: 'green' as const }] : []),
        { san: f.gespielt, farbe: 'red' as const },
      ],
    })
  }
</script>

<section class="analyse">
  <h2>Deine Theorie</h2>

  {#if !anmeldung.benutzerId}
    <p>Melde dich mit Lichess an. Dann prüft Zugkraft deine letzten Partien gegen die Meistertheorie.</p>
  {:else}
    <div class="steuerung">
      <label>
        Partien
        <select bind:value={anzahl} disabled={laeuft}>
          <option value={20}>20</option>
          <option value={30}>30</option>
          <option value={50}>50</option>
          <option value={100}>100</option>
        </select>
      </label>
      <button type="button" onclick={starten} disabled={laeuft}>
        {rueckmeldung ? 'Neu auswerten' : 'Auswerten'}
      </button>
    </div>

    {#if laeuft}
      <p>
        {#if fortschritt}
          Prüfe Partie {fortschritt.partie} von {fortschritt.partienGesamt}.
          {anfragen} Stellungen bei Lichess abgefragt.
          <progress max={fortschritt.partienGesamt} value={fortschritt.partie}></progress>
        {:else}
          Lade deine Partien von Lichess …
        {/if}
      </p>
      <p class="leise">Lichess erlaubt nur eine Anfrage nach der anderen. Beim ersten Mal dauert das ein paar Minuten, danach kommen die Stellungen aus dem Zwischenspeicher.</p>
    {/if}

    {#if fehler}
      <p class="fehler">Die Auswertung ist fehlgeschlagen: {fehler}</p>
    {/if}

    {#if rueckmeldung}
      <p class="zusammenfassung">{rueckmeldung.zusammenfassung}</p>
      {#if rueckmeldung.tiefste}
        <p>Am weitesten in der Theorie warst du mit {rueckmeldung.tiefste.zuege} Zügen in der {rueckmeldung.tiefste.variante}.</p>
      {/if}

      <h3>Hier bist du gut</h3>
      {#if rueckmeldung.staerken.length}
        <ul class="staerken">
          {#each rueckmeldung.staerken as h (h.text)}
            <li>{h.text}</li>
          {/each}
        </ul>
      {:else}
        <p class="leise">Noch keine Eröffnung, die du mehrfach sicher bis tief in die Theorie spielst.</p>
      {/if}

      <h3>Darin musst du dich verbessern</h3>
      {#if rueckmeldung.schwaechen.length}
        <ul class="schwaechen">
          {#each rueckmeldung.schwaechen as h (h.text)}
            <li>
              {h.text}
              {#if h.fehler}
                <button type="button" class="klein" onclick={() => zeigeFehler(h.fehler!)}>Stellung zeigen</button>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="leise">Du hast in diesen Partien nie als Erste die Theorie verlassen. Sehr gut!</p>
      {/if}

      {#if rueckmeldung.fehler.length}
        <h3>Deine häufigsten Abweichungen</h3>
        <ul class="fehlerliste">
          {#each rueckmeldung.fehler as f (f.fen + f.gespielt)}
            <li>
              {f.text}
              <button type="button" class="klein" onclick={() => zeigeFehler(f)}>Stellung zeigen</button>
            </li>
          {/each}
        </ul>
        <p class="leise">Auf dem Brett zeigt ein grüner Pfeil den Theoriezug und ein roter Pfeil deinen Zug.</p>
      {/if}
    {/if}
  {/if}
</section>

<style>
  h2 {
    margin-top: 0;
    font-size: 1.1rem;
  }
  h3 {
    font-size: 1rem;
    margin-bottom: 0.3rem;
  }
  .steuerung {
    display: flex;
    gap: 0.75rem;
    align-items: center;
  }
  progress {
    display: block;
    width: 100%;
    margin-top: 0.3rem;
  }
  .zusammenfassung {
    font-weight: 600;
  }
  ul {
    padding-left: 1.2rem;
  }
  li {
    margin-bottom: 0.5rem;
  }
  .staerken li::marker {
    color: #2e7d32;
  }
  .schwaechen li::marker,
  .fehlerliste li::marker {
    color: #c62828;
  }
  .klein {
    font-size: 0.8rem;
    margin-left: 0.3rem;
  }
  .leise {
    color: #6b6359;
    font-size: 0.9rem;
  }
  .fehler {
    color: #a33;
  }
</style>

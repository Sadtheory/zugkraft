<!--
  Repertoire direkt in eine Lichess-Studie schicken: neue Studie oder eine bestehende
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { anmeldung } from '../lichess/anmeldung.svelte'
  import { studienVon, LichessFehler, type Sichtbarkeit, type StudienInfo } from '../lichess/api'
  import { anLichessSenden, studienLinkVon, type SendeErgebnis } from '../lichess/studieSenden'
  import { ladeNamensliste } from '../lernen/namensbaum'
  import { kapitelAlsPgn, KAPITEL_JE_STUDIE, type ExportKnoten } from '../repertoire/pgnExport'
  import type { Farbe } from '../repertoire/typen'

  let {
    wurzel,
    titel,
    farbe,
    schliessen,
  }: {
    /** der Zugbaum, der gesendet wird */
    wurzel: () => ExportKnoten
    /** etwa "Repertoire von DrNykterstein" */
    titel: string
    farbe: Farbe
    schliessen: () => void
  } = $props()

  const FARBNAME: Record<Farbe, string> = { white: 'Weiß', black: 'Schwarz' }

  let art = $state<'neu' | 'bestehend'>('neu')
  // Der Vorschlag hängt am Titel, kann aber frei geändert werden
  // svelte-ignore state_referenced_locally
  let name = $state(`${titel} (${FARBNAME[farbe]})`)
  let sichtbarkeit = $state<Sichtbarkeit>('private')
  let studien = $state<StudienInfo[] | null>(null)
  let gewaehlt = $state('')
  let laeuft = $state(false)
  let fortschritt = $state('')
  let fehler = $state<string | null>(null)
  let ergebnis = $state<SendeErgebnis | null>(null)

  // Bestehende Studien erst laden, wenn man sie braucht
  $effect(() => {
    if (art !== 'bestehend' || studien || !anmeldung.token || !anmeldung.benutzer) return
    studienVon(anmeldung.benutzer, anmeldung.token)
      .then((liste) => {
        studien = liste
        gewaehlt = liste[0]?.id ?? ''
      })
      .catch((e) => (fehler = `Deine Studien ließen sich nicht laden: ${(e as Error).message}`))
  })

  async function senden() {
    if (!anmeldung.token) return
    fehler = null
    laeuft = true
    try {
      const kapitel = kapitelAlsPgn(wurzel(), await ladeNamensliste(), { titel, farbe })
      if (!kapitel.length) throw new Error('Es gibt noch keine Linien zum Senden.')
      const studie = studien?.find((s) => s.id === gewaehlt)
      const ziel =
        art === 'neu'
          ? { art: 'neu' as const, name: name.trim() || titel, sichtbarkeit }
          : { art: 'bestehend' as const, id: gewaehlt, name: studie?.name ?? gewaehlt }
      if (ziel.art === 'bestehend' && !ziel.id) throw new Error('Wähle eine Studie aus.')
      ergebnis = await anLichessSenden(anmeldung.token, kapitel, farbe, ziel, (t) => (fortschritt = t))
    } catch (e) {
      fehler =
        e instanceof LichessFehler && e.status === 429
          ? 'Lichess bittet um eine Pause. Versuch es in einer Minute noch einmal.'
          : e instanceof LichessFehler && (e.status === 401 || e.status === 403)
            ? 'Lichess erlaubt das nicht. Melde dich neu an und erlaube Zugkraft, Studien anzulegen.'
            : (e as Error).message
    } finally {
      laeuft = false
      fortschritt = ''
    }
  }
</script>

<div class="studie" role="region" aria-label="An Lichess-Studie senden">
  <div class="kopf">
    <h3>An Lichess-Studie senden</h3>
    <button type="button" class="schliessen" onclick={schliessen} aria-label="Schließen">×</button>
  </div>

  {#if !anmeldung.token}
    <p>Melde dich bei Lichess an, dann legt Zugkraft die Studie für dich an.</p>
    <button type="button" class="primaer" onclick={() => anmeldung.anmelden()}>Mit Lichess anmelden</button>
  {:else if !anmeldung.darfStudienSchreiben}
    <p>
      Deine Anmeldung erlaubt Zugkraft bisher nur, Studien zu lesen. Melde dich einmal neu an und bestätige bei Lichess, dass
      Zugkraft Studien anlegen darf. Danach musst du die Vorschau noch einmal öffnen.
    </p>
    <button type="button" class="primaer" onclick={() => anmeldung.anmelden()}>Neu anmelden</button>
  {:else if ergebnis}
    <p class="gut">Fertig. Zugkraft hat {ergebnis.studien.reduce((n, s) => n + s.kapitel, 0)} Kapitel gesendet.</p>
    <ul class="links">
      {#each ergebnis.studien as s (s.id)}
        <li><a href={studienLinkVon(s.id)} target="_blank" rel="noopener">{s.name}</a> · {s.kapitel} Kapitel</li>
      {/each}
    </ul>
    {#if ergebnis.warnung}<p class="leise">Hinweis von Lichess: {ergebnis.warnung}</p>{/if}
  {:else}
    <div class="wahl" role="radiogroup" aria-label="Ziel">
      <label><input type="radio" bind:group={art} value="neu" disabled={laeuft} /> Neue Studie</label>
      <label><input type="radio" bind:group={art} value="bestehend" disabled={laeuft} /> In eine bestehende Studie</label>
    </div>

    {#if art === 'neu'}
      <label class="feld">
        <span>Name</span>
        <input type="text" bind:value={name} maxlength="100" disabled={laeuft} />
      </label>
      <label class="feld">
        <span>Sichtbarkeit</span>
        <select bind:value={sichtbarkeit} disabled={laeuft}>
          <option value="private">Privat, nur du</option>
          <option value="unlisted">Nicht gelistet, wer den Link hat</option>
          <option value="public">Öffentlich</option>
        </select>
      </label>
      <p class="leise">Jede Eröffnung wird ein Kapitel. Mehr als {KAPITEL_JE_STUDIE - 1} Kapitel verteilt Zugkraft auf mehrere Studien.</p>
    {:else}
      <label class="feld">
        <span>Studie</span>
        {#if studien}
          <select bind:value={gewaehlt} disabled={laeuft || !studien.length}>
            {#each studien as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
          </select>
        {:else}
          <span class="leise">Lade deine Studien …</span>
        {/if}
      </label>
      {#if studien && !studien.length}<p class="leise">Du hast noch keine Studien.</p>{/if}
      <p class="leise">Die Kapitel kommen zu den vorhandenen dazu. Eine Studie fasst höchstens {KAPITEL_JE_STUDIE} Kapitel.</p>
    {/if}

    {#if fehler}<p class="schlecht">{fehler}</p>{/if}
    <button type="button" class="primaer" disabled={laeuft} onclick={senden}>
      {laeuft ? fortschritt || 'Sende …' : 'An Lichess senden'}
    </button>
  {/if}
</div>

<style>
  .studie {
    margin-top: 0.8rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--rand);
    border-radius: var(--radius, 10px);
    background: rgba(255, 255, 255, 0.02);
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .kopf {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h3 {
    margin: 0;
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
  }
  .schliessen {
    background: none;
    border: none;
    color: var(--text-leise);
    font-size: 1.2rem;
    cursor: pointer;
  }
  p {
    margin: 0;
    font-size: 0.9rem;
  }
  .leise {
    color: var(--text-leise);
    font-size: 0.82rem;
  }
  .gut {
    color: #6fd39b;
  }
  .schlecht {
    color: #f87171;
  }
  .wahl {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
    font-size: 0.9rem;
  }
  .feld {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.85rem;
    color: var(--text-leise);
  }
  .feld input,
  .feld select {
    font: inherit;
    color: var(--text);
    background: var(--flaeche);
    border: 1px solid var(--rand);
    border-radius: 6px;
    padding: 0.4rem 0.5rem;
  }
  .links {
    margin: 0;
    padding-left: 1.1rem;
    font-size: 0.9rem;
  }
  .links a {
    color: #9db3ff;
  }
  .primaer {
    align-self: flex-start;
  }
</style>

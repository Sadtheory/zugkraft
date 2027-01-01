<!--
  Repertoire direkt in eine Lichess-Studie schicken: neue Studie oder eine bestehende
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { mehrzahl, t } from '../sprache/sprache.svelte'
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

  const FARBNAME: Record<Farbe, string> = { white: t('Weiß', 'White'), black: t('Schwarz', 'Black') }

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
      .catch((e) => (fehler = t(`Deine Studien ließen sich nicht laden: ${(e as Error).message}`, `Could not load your studies: ${(e as Error).message}`)))
  })

  async function senden() {
    if (!anmeldung.token) return
    fehler = null
    laeuft = true
    try {
      const kapitel = kapitelAlsPgn(wurzel(), await ladeNamensliste(), { titel, farbe })
      if (!kapitel.length) throw new Error(t('Es gibt noch keine Linien zum Senden.', 'There are no lines to send yet.'))
      const studie = studien?.find((s) => s.id === gewaehlt)
      const ziel =
        art === 'neu'
          ? { art: 'neu' as const, name: name.trim() || titel, sichtbarkeit }
          : { art: 'bestehend' as const, id: gewaehlt, name: studie?.name ?? gewaehlt }
      if (ziel.art === 'bestehend' && !ziel.id) throw new Error(t('Wähle eine Studie aus.', 'Choose a study.'))
      ergebnis = await anLichessSenden(anmeldung.token, kapitel, farbe, ziel, (text) => (fortschritt = text))
    } catch (e) {
      fehler =
        e instanceof LichessFehler && e.status === 429
          ? t('Lichess bittet um eine Pause. Versuch es in einer Minute noch einmal.', 'Lichess asks for a break. Try again in a minute.')
          : e instanceof LichessFehler && (e.status === 401 || e.status === 403)
            ? t('Lichess erlaubt das nicht. Melde dich neu an und erlaube Zugkraft, Studien anzulegen.', 'Lichess does not allow this. Sign in again and allow Zugkraft to create studies.')
            : (e as Error).message
    } finally {
      laeuft = false
      fortschritt = ''
    }
  }
</script>

<div class="studie" role="region" aria-label={t('An Lichess-Studie senden', 'Send to a Lichess study')}>
  <div class="kopf">
    <h3>{t('An Lichess-Studie senden', 'Send to a Lichess study')}</h3>
    <button type="button" class="schliessen" onclick={schliessen} aria-label={t('Schließen', 'Close')}>×</button>
  </div>

  {#if !anmeldung.token}
    <p>{t('Melde dich bei Lichess an, dann legt Zugkraft die Studie für dich an.', 'Sign in with Lichess and Zugkraft creates the study for you.')}</p>
    <button type="button" class="primaer" onclick={() => anmeldung.anmelden()}>{t('Mit Lichess anmelden', 'Sign in with Lichess')}</button>
  {:else if !anmeldung.darfStudienSchreiben}
    <p>
      {t(
        'Deine Anmeldung erlaubt Zugkraft bisher nur, Studien zu lesen. Melde dich einmal neu an und bestätige bei Lichess, dass Zugkraft Studien anlegen darf. Danach musst du die Vorschau noch einmal öffnen.',
        'Your sign-in only lets Zugkraft read studies so far. Sign in again once and confirm on Lichess that Zugkraft may create studies. Then open the preview again.',
      )}
    </p>
    <button type="button" class="primaer" onclick={() => anmeldung.anmelden()}>{t('Neu anmelden', 'Sign in again')}</button>
  {:else if ergebnis}
    {@const gesendet = ergebnis.studien.reduce((n, s) => n + s.kapitel, 0)}
    <p class="gut">{t(`Fertig. Zugkraft hat ${gesendet} Kapitel gesendet.`, `Done. Zugkraft sent ${gesendet} ${gesendet === 1 ? 'chapter' : 'chapters'}.`)}</p>
    <ul class="links">
      {#each ergebnis.studien as s (s.id)}
        <li><a href={studienLinkVon(s.id)} target="_blank" rel="noopener">{s.name}</a> · {mehrzahl(s.kapitel, 'Kapitel', 'Kapitel', 'chapter', 'chapters')}</li>
      {/each}
    </ul>
    {#if ergebnis.warnung}<p class="leise">{t('Hinweis von Lichess', 'Note from Lichess')}: {ergebnis.warnung}</p>{/if}
  {:else}
    <div class="wahl" role="radiogroup" aria-label={t('Ziel', 'Target')}>
      <label><input type="radio" bind:group={art} value="neu" disabled={laeuft} /> {t('Neue Studie', 'New study')}</label>
      <label><input type="radio" bind:group={art} value="bestehend" disabled={laeuft} /> {t('In eine bestehende Studie', 'Into an existing study')}</label>
    </div>

    {#if art === 'neu'}
      <label class="feld">
        <span>{t('Name', 'Name')}</span>
        <input type="text" bind:value={name} maxlength="100" disabled={laeuft} />
      </label>
      <label class="feld">
        <span>{t('Sichtbarkeit', 'Visibility')}</span>
        <select bind:value={sichtbarkeit} disabled={laeuft}>
          <option value="private">{t('Privat, nur du', 'Private, only you')}</option>
          <option value="unlisted">{t('Nicht gelistet, wer den Link hat', 'Unlisted, anyone with the link')}</option>
          <option value="public">{t('Öffentlich', 'Public')}</option>
        </select>
      </label>
      <p class="leise">{t(`Jede Eröffnung wird ein Kapitel. Mehr als ${KAPITEL_JE_STUDIE - 1} Kapitel verteilt Zugkraft auf mehrere Studien.`, `Each opening becomes a chapter. More than ${KAPITEL_JE_STUDIE - 1} chapters are spread over several studies.`)}</p>
    {:else}
      <label class="feld">
        <span>{t('Studie', 'Study')}</span>
        {#if studien}
          <select bind:value={gewaehlt} disabled={laeuft || !studien.length}>
            {#each studien as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
          </select>
        {:else}
          <span class="leise">{t('Lade deine Studien …', 'Loading your studies …')}</span>
        {/if}
      </label>
      {#if studien && !studien.length}<p class="leise">{t('Du hast noch keine Studien.', 'You have no studies yet.')}</p>{/if}
      <p class="leise">{t(`Die Kapitel kommen zu den vorhandenen dazu. Eine Studie fasst höchstens ${KAPITEL_JE_STUDIE} Kapitel.`, `The chapters are added to the existing ones. A study holds at most ${KAPITEL_JE_STUDIE} chapters.`)}</p>
    {/if}

    {#if fehler}<p class="schlecht">{fehler}</p>{/if}
    <button type="button" class="primaer" disabled={laeuft} onclick={senden}>
      {laeuft ? fortschritt || t('Sende …', 'Sending …') : t('An Lichess senden', 'Send to Lichess')}
    </button>
  {/if}
</div>

<style>
  .studie {
    margin-top: 0.8rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--rand);
    border-radius: var(--radius, 10px);
    background: color-mix(in srgb, var(--text) 3%, transparent);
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
    font-size: var(--schrift-klein);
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
    font-size: var(--schrift-text);
  }
  .leise {
    color: var(--text-leise);
    font-size: var(--schrift-neben);
  }
  .gut {
    color: var(--gut);
  }
  .schlecht {
    color: var(--schlecht);
  }
  .wahl {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
    font-size: var(--schrift-text);
  }
  .feld {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: var(--schrift-neben);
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
    font-size: var(--schrift-text);
  }
  .links a {
    color: var(--akzent);
  }
  .primaer {
    align-self: flex-start;
  }
</style>

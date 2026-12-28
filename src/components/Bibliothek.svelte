<!--
  Bibliothek: Ordner mit Repertoires. Hier wählt, legt an, benennt um, verschiebt und löscht man.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { mehrzahl, nameAnzeige, t } from '../sprache/sprache.svelte'
  import { bibliothek, FARBNAME } from '../lernen/bibliothek.svelte'
  import { kartei } from '../lernen/kartei.svelte'
  import type { Farbe, Repertoire } from '../repertoire/typen'

  interface Props {
    /** wird nach der Wahl eines Repertoires aufgerufen */
    gewaehlt: (rep: Repertoire) => void
  }

  let { gewaehlt }: Props = $props()

  let form = $state<'ordner' | 'repertoire' | null>(null)
  let neuName = $state('')
  let neuFarbe = $state<Farbe>('white')
  let neuOrdner = $state<string>('')
  /** ID des Repertoires oder Ordners, der gerade bearbeitet wird */
  let bearbeiten = $state<string | null>(null)
  let bearbName = $state('')
  let bearbOrdner = $state('')

  const vorhanden = $derived(new Set(kartei.karten.map((k) => k.id)))
  const anzahl = (r: Repertoire) => r.kartenIds.filter((id) => vorhanden.has(id)).length

  function formOeffnen(art: 'ordner' | 'repertoire') {
    form = form === art ? null : art
    neuName = ''
    neuFarbe = bibliothek.aktiv?.farbe ?? 'white'
    neuOrdner = bibliothek.aktiv?.mappeId ?? bibliothek.farbOrdner(neuFarbe)?.id ?? ''
    bearbeiten = null
  }

  async function anlegen(e: SubmitEvent) {
    e.preventDefault()
    if (form === 'ordner') {
      await bibliothek.ordnerAnlegen(neuName)
    } else if (form === 'repertoire') {
      const rep = await bibliothek.anlegen(neuName || t(`Neues Repertoire (${FARBNAME[neuFarbe]})`, `New repertoire (${nameAnzeige(FARBNAME[neuFarbe])})`), neuFarbe, neuOrdner || null)
      bibliothek.waehlen(rep.id)
      gewaehlt(rep)
    }
    form = null
  }

  function bearbeitenOeffnen(id: string, name: string, ordner: string | null = null) {
    if (bearbeiten === id) {
      bearbeiten = null
      return
    }
    bearbeiten = id
    bearbName = name
    bearbOrdner = ordner ?? ''
    form = null
  }

  async function repSpeichern(e: SubmitEvent, r: Repertoire) {
    e.preventDefault()
    await bibliothek.umbenennen(r.id, bearbName)
    await bibliothek.verschieben(r.id, bearbOrdner || null)
    bearbeiten = null
  }

  async function repLoeschen(r: Repertoire) {
    const weg = bibliothek.nurHier(r.id, r.kartenIds).filter((id) => vorhanden.has(id)).length
    const bleiben = anzahl(r) - weg
    const frage =
      t(`Repertoire „${r.name}“ löschen?\n\n`, `Delete repertoire “${nameAnzeige(r.name)}”?\n\n`) +
      (weg
        ? t(
            `${mehrzahl(weg, 'Karte steht', 'Karten stehen', '', '')} nur hier und ${weg === 1 ? 'wird' : 'werden'} samt Lernstand gelöscht.`,
            `${mehrzahl(weg, '', '', 'card is', 'cards are')} only here and will be deleted with their progress.`,
          )
        : t('Keine Karte geht verloren.', 'No card is lost.')) +
      (bleiben
        ? t(
            ` ${mehrzahl(bleiben, 'Karte bleibt', 'Karten bleiben', '', '')} in anderen Repertoires erhalten.`,
            ` ${mehrzahl(bleiben, '', '', 'card stays', 'cards stay')} in other repertoires.`,
          )
        : '')
    if (!confirm(frage)) return
    bearbeiten = null
    await bibliothek.loeschen(r.id)
  }

  async function ordnerSpeichern(e: SubmitEvent, id: string) {
    e.preventDefault()
    await bibliothek.ordnerUmbenennen(id, bearbName)
    bearbeiten = null
  }

  async function ordnerLoeschen(id: string, name: string) {
    const n = bibliothek.imOrdner(id).length
    const text = t(
      `Ordner „${name}“ löschen?${n ? ` ${mehrzahl(n, 'Repertoire darin rückt', 'Repertoires darin rücken', '', '')} nach oben, nichts geht verloren.` : ''}`,
      `Delete folder “${nameAnzeige(name)}”?${n ? ` ${mehrzahl(n, '', '', 'repertoire inside moves', 'repertoires inside move')} to the top level, nothing is lost.` : ''}`,
    )
    if (!confirm(text)) return
    bearbeiten = null
    await bibliothek.ordnerLoeschen(id)
  }

  function waehlen(r: Repertoire) {
    bibliothek.waehlen(r.id)
    gewaehlt(r)
  }
</script>

{#snippet repZeile(r: Repertoire)}
  <li class="rep" class:aktiv={bibliothek.aktiv?.id === r.id}>
    <div class="zeile">
      <button type="button" class="waehlen" onclick={() => waehlen(r)}>
        <span class="farbpunkt" class:schwarz={r.farbe === 'black'} title={nameAnzeige(FARBNAME[r.farbe])}></span>
        <span class="name">{nameAnzeige(r.name)}</span>
        <span class="info">{mehrzahl(anzahl(r), 'Karte', 'Karten', 'card', 'cards')}{r.kapitel.length ? ` · ${mehrzahl(r.kapitel.length, 'Kapitel', 'Kapitel', 'chapter', 'chapters')}` : ''}</span>
      </button>
      <button type="button" class="symbol" aria-label={t(`${r.name} bearbeiten`, `Edit ${nameAnzeige(r.name)}`)} aria-expanded={bearbeiten === r.id} onclick={() => bearbeitenOeffnen(r.id, r.name, r.mappeId)}>✎</button>
    </div>
    {#if bearbeiten === r.id}
      <form class="formular" onsubmit={(e) => repSpeichern(e, r)}>
        <label><span>{t('Name', 'Name')}</span><input type="text" bind:value={bearbName} maxlength="80" /></label>
        <label>
          <span>{t('Ordner', 'Folder')}</span>
          <select bind:value={bearbOrdner}>
            <option value="">{t('Kein Ordner', 'No folder')}</option>
            {#each bibliothek.mappen as m (m.id)}<option value={m.id}>{nameAnzeige(m.name)}</option>{/each}
          </select>
        </label>
        <div class="knoepfe">
          <button type="submit" class="primaer">{t('Speichern', 'Save')}</button>
          <button type="button" class="gefahr" onclick={() => repLoeschen(r)}>{t('Löschen', 'Delete')}</button>
        </div>
      </form>
    {/if}
  </li>
{/snippet}

<section class="bibliothek" aria-label={t('Bibliothek', 'Library')}>
  <div class="kopf">
    <h3>{t('Bibliothek', 'Library')}</h3>
    <button type="button" aria-expanded={form === 'ordner'} onclick={() => formOeffnen('ordner')}>+ {t('Ordner', 'Folder')}</button>
    <button type="button" aria-expanded={form === 'repertoire'} onclick={() => formOeffnen('repertoire')}>+ Repertoire</button>
  </div>

  {#if form}
    <form class="formular" onsubmit={anlegen}>
      <label>
        <span>{form === 'ordner' ? t('Name des Ordners', 'Folder name') : t('Name des Repertoires', 'Repertoire name')}</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input type="text" bind:value={neuName} maxlength="80" autofocus placeholder={form === 'ordner' ? t('etwa Weiß 1. e4', 'e.g. White 1. e4') : t('etwa London-System', 'e.g. London System')} />
      </label>
      {#if form === 'repertoire'}
        <div class="farbwahl" role="radiogroup" aria-label={t('Farbe', 'Color')}>
          {#each ['white', 'black'] as const as f (f)}
            <label class="radio"><input type="radio" bind:group={neuFarbe} value={f} /> {nameAnzeige(FARBNAME[f])}</label>
          {/each}
        </div>
        <label>
          <span>{t('Ordner', 'Folder')}</span>
          <select bind:value={neuOrdner}>
            <option value="">{t('Kein Ordner', 'No folder')}</option>
            {#each bibliothek.mappen as m (m.id)}<option value={m.id}>{nameAnzeige(m.name)}</option>{/each}
          </select>
        </label>
      {/if}
      <div class="knoepfe">
        <button type="submit" class="primaer">{t('Anlegen', 'Create')}</button>
        <button type="button" onclick={() => (form = null)}>{t('Abbrechen', 'Cancel')}</button>
      </div>
    </form>
  {/if}

  <ul class="liste">
    {#each bibliothek.mappen as m (m.id)}
      {@const reps = bibliothek.imOrdner(m.id)}
      <li class="mappe">
        <div class="zeile">
          <span class="mappenname"><span aria-hidden="true">▤</span> {nameAnzeige(m.name)}</span>
          <button type="button" class="symbol" aria-label={t(`Ordner ${m.name} bearbeiten`, `Edit folder ${nameAnzeige(m.name)}`)} aria-expanded={bearbeiten === m.id} onclick={() => bearbeitenOeffnen(m.id, m.name)}>✎</button>
        </div>
        {#if bearbeiten === m.id}
          <form class="formular" onsubmit={(e) => ordnerSpeichern(e, m.id)}>
            <label><span>{t('Name', 'Name')}</span><input type="text" bind:value={bearbName} maxlength="80" /></label>
            <div class="knoepfe">
              <button type="submit" class="primaer">{t('Speichern', 'Save')}</button>
              {#if !m.farbe}<button type="button" class="gefahr" onclick={() => ordnerLoeschen(m.id, m.name)}>{t('Löschen', 'Delete')}</button>{/if}
            </div>
          </form>
        {/if}
        <ul>
          {#each reps as r (r.id)}{@render repZeile(r)}{/each}
          {#if !reps.length}<li class="leer">{t('Noch leer. Über ✎ bei einem Repertoire kannst du es hierher verschieben.', 'Still empty. Use ✎ on a repertoire to move it here.')}</li>{/if}
        </ul>
      </li>
    {/each}
    {#each bibliothek.imOrdner(null) as r (r.id)}{@render repZeile(r)}{/each}
  </ul>
  {#if !bibliothek.repertoires.length}
    <p class="leer">{t('Noch kein Repertoire. Lege eins an oder übernimm eine Linie vom Brett.', 'No repertoire yet. Create one or add a line from the board.')}</p>
  {/if}
</section>

<style>
  .bibliothek {
    border: 1px solid var(--rand);
    border-radius: 10px;
    background: var(--flaeche);
    padding: 0.75rem;
    margin-bottom: 0.75rem;
  }
  .kopf {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin-bottom: 0.5rem;
  }
  .kopf h3 {
    flex: 1;
    margin: 0;
    font-size: var(--schrift-neben);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-leise);
  }
  .kopf button {
    padding: 0.25rem 0.6rem;
    font-size: var(--schrift-neben);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .mappe > ul {
    margin-left: 1rem;
    border-left: 1px solid var(--rand);
    padding-left: 0.4rem;
  }
  .zeile {
    display: flex;
    align-items: center;
    gap: 0.3rem;
  }
  .mappenname {
    flex: 1;
    font-weight: 700;
    font-size: var(--schrift-text);
    padding: 0.35rem 0.25rem;
  }
  .waehlen {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    border: 1px solid transparent;
    background: transparent;
    text-align: left;
    padding: 0.35rem 0.5rem;
    border-radius: 6px;
  }
  .waehlen:hover {
    background: var(--flaeche-hoch);
  }
  .rep.aktiv > .zeile .waehlen {
    border-color: var(--akzent);
    background: var(--flaeche-hoch);
  }
  .name {
    flex: 1 1 6rem;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .info {
    font-size: var(--schrift-klein);
    color: var(--text-leise);
    text-align: right;
  }
  .symbol {
    border: none;
    background: transparent;
    color: var(--text-leise);
    padding: 0.25rem 0.45rem;
  }
  .symbol:hover {
    color: var(--text);
  }
  .farbpunkt {
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 50%;
    background: #f2f2f2;
    border: 1px solid #888;
    flex: none;
  }
  .farbpunkt.schwarz {
    background: #222;
  }
  .leer {
    font-size: var(--schrift-neben);
    color: var(--text-sehr-leise);
    padding: 0.3rem 0.5rem;
  }
  .formular {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
    padding: 0.5rem;
    margin: 0.25rem 0 0.5rem;
    border-radius: 8px;
    background: var(--grund);
  }
  .formular label {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    flex: 1 1 10rem;
    font-size: var(--schrift-klein);
    color: var(--text-leise);
  }
  .formular label.radio {
    flex-direction: row;
    align-items: center;
    flex: none;
    font-size: var(--schrift-text);
    color: var(--text);
  }
  .farbwahl {
    display: flex;
    gap: 0.9rem;
    align-items: center;
  }
  .formular input[type='text'],
  .formular select {
    font: inherit;
    font-size: var(--schrift-text);
    color: var(--text);
    background: var(--flaeche);
    border: 1px solid var(--rand);
    border-radius: 6px;
    padding: 0.35rem 0.5rem;
  }
  .knoepfe {
    display: flex;
    gap: 0.4rem;
    width: 100%;
  }
  .gefahr {
    color: var(--schlecht);
  }
  .gefahr:hover:not(:disabled) {
    background: var(--schlecht-flaeche);
  }
  .knoepfe button {
    padding: 0.3rem 0.7rem;
    font-size: var(--schrift-neben);
  }
</style>

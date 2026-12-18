<!--
  Eigene Ansicht für Impressum, Datenschutz und Lizenzen. Sie liegt über der App,
  damit Training und Brett beim Lesen erhalten bleiben. Erreichbar über
  #impressum, #datenschutz und #lizenzen, Escape oder "Zurück" schließt sie.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts" module>
  export type RechtsBereich = 'impressum' | 'datenschutz' | 'lizenzen'
  export const RECHTS_BEREICHE: RechtsBereich[] = ['impressum', 'datenschutz', 'lizenzen']
</script>

<script lang="ts">
  import { ANGABEN, QUELLCODE } from '../rechtliches/angaben'
  import chessjsLizenz from '../../node_modules/chess.js/LICENSE?raw'
  import fsrsLizenz from '../../node_modules/ts-fsrs/LICENSE?raw'
  import svelteLizenz from '../../node_modules/svelte/LICENSE.md?raw'

  interface Props {
    bereich: RechtsBereich
    schliessen: () => void
  }

  let { bereich, schliessen }: Props = $props()

  const TITEL: Record<RechtsBereich, string> = {
    impressum: 'Impressum',
    datenschutz: 'Datenschutz',
    lizenzen: 'Lizenzen',
  }

  let seite = $state<HTMLElement | null>(null)

  // Beim Wechsel des Bereichs oben anfangen und den Fokus in die Ansicht holen
  $effect(() => {
    void bereich
    seite?.scrollTo(0, 0)
    seite?.focus()
  })

  function taste(e: KeyboardEvent) {
    if (e.key === 'Escape') schliessen()
  }
</script>

<svelte:window onkeydown={taste} />

{#snippet fehlt(was: string)}
  <span class="fehlt">[{was} fehlt]</span>
{/snippet}

<div class="rechtliches" role="dialog" aria-modal="true" aria-labelledby="rechtliches-titel" tabindex="-1" bind:this={seite}>
  <div class="spalte">
    <div class="oben">
      <button type="button" class="zurueck" onclick={schliessen}>← Zurück zur App</button>
      <nav class="wahl" aria-label="Rechtliches">
        {#each RECHTS_BEREICHE as b (b)}
          <a href={`#${b}`} class:aktiv={b === bereich} aria-current={b === bereich ? 'page' : undefined}>{TITEL[b]}</a>
        {/each}
      </nav>
    </div>

    <h1 id="rechtliches-titel">{TITEL[bereich]}</h1>

    {#if bereich === 'impressum'}
      <h2>Angaben gemäß § 5 DDG</h2>
      <p>
        {#if ANGABEN.name}{ANGABEN.name}{:else}{@render fehlt('Name')}{/if}<br />
        {#if ANGABEN.anschrift.length}
          {#each ANGABEN.anschrift as zeile, i (i)}{zeile}<br />{/each}
        {:else}
          {@render fehlt('Anschrift')}
        {/if}
      </p>
      <h2>Kontakt</h2>
      <p>
        E-Mail:
        {#if ANGABEN.email}<a href={`mailto:${ANGABEN.email}`}>{ANGABEN.email}</a>{:else}{@render fehlt('E-Mail-Adresse')}{/if}
      </p>
      <h2>Kein offizielles Lichess-Angebot</h2>
      <p>
        Zugkraft ist ein privates Projekt. Es nutzt die öffentliche Schnittstelle von
        <a href="https://lichess.org" target="_blank" rel="noopener">Lichess</a>, gehört aber nicht zu Lichess und wird
        von Lichess weder betrieben noch geprüft.
      </p>
    {:else if bereich === 'datenschutz'}
      <p class="kurz">
        Kurz gesagt: Zugkraft hat keine eigenen Benutzerkonten, setzt keine Cookies, nutzt keine Tracker und zeigt keine
        Werbung. Deine Karten und Repertoires bleiben in deinem Browser.
      </p>

      <h2>Verantwortlich</h2>
      <p>
        {#if ANGABEN.name}{ANGABEN.name}{:else}{@render fehlt('Name')}{/if}, Anschrift und E-Mail siehe
        <a href="#impressum">Impressum</a>.
      </p>

      <h2>Hosting bei Railway</h2>
      <p>
        Die Seite liegt bei der Railway Corporation in den USA. Beim Aufruf speichert der Server
        technisch nötige Angaben in Protokollen, etwa deine IP-Adresse, Zeitpunkt, aufgerufene Datei und Browserkennung.
        Das dient dem sicheren Betrieb der Seite. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Weil Railway in den USA
        sitzt, können diese Daten dorthin übermittelt werden. Grundlage dafür sind die Standardvertragsklauseln der
        EU-Kommission im Auftragsverarbeitungsvertrag mit Railway. Mehr steht in der
        <a href="https://railway.com/legal/privacy" target="_blank" rel="noopener">Datenschutzerklärung von Railway</a>.
      </p>

      <h2>Speicherung in deinem Browser</h2>
      <p>Zugkraft speichert nur, was es zum Funktionieren braucht, und zwar nur auf deinem Gerät:</p>
      <ul>
        <li><b>IndexedDB:</b> Lernkarten mit Lernstand, Repertoires, Ordner und Kapitel.</li>
        <li>
          <b>localStorage:</b> der Zugangsschlüssel von Lichess nach der Anmeldung, das zuletzt gewählte Repertoire, der
          Trainingsbereich und ob Stockfish an ist.
        </li>
        <li><b>sessionStorage:</b> ein Prüfwert, der nur während der Anmeldung bei Lichess kurz gebraucht wird.</li>
      </ul>
      <p>
        Diese Daten gehen an niemanden, außer du exportierst sie selbst oder schickst ein Repertoire an Lichess. Weil der
        Speicher für die gewünschten Funktionen nötig ist, braucht er nach § 25 Abs. 2 Nr. 2 TDDDG keine Einwilligung.
        Löschen kannst du alles, indem du dich abmeldest und die Website-Daten in deinem Browser löschst.
      </p>

      <h2>Lichess</h2>
      <p>
        Einige Funktionen holen Daten direkt aus deinem Browser von Lichess: der Explorer und die Meistertheorie von
        explorer.lichess.ovh, deine Partien und Studien sowie das Anlegen einer Studie von lichess.org. Dabei erhält Lichess
        deine IP-Adresse und, wenn du angemeldet bist, deinen Zugangsschlüssel. Anbieter ist die Association Lichess,
        Frankreich. Es gilt die <a href="https://lichess.org/privacy" target="_blank" rel="noopener">Datenschutzerklärung von Lichess</a>.
      </p>
      <p>
        Die Anmeldung läuft über die Seite von Lichess. Zugkraft sieht dein Passwort nie und bittet nur um zwei Rechte:
        Studien lesen und Studien schreiben. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO, weil du diese Funktionen selbst
        aufrufst. Den Zugang kannst du jederzeit mit „Abmelden“ oder in deinen Lichess-Einstellungen widerrufen.
      </p>

      <h2>Stockfish</h2>
      <p>Die Engine läuft vollständig in deinem Browser. Dafür werden keine Daten verschickt.</p>

      <h2>Deine Rechte</h2>
      <p>
        Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und
        Widerspruch nach Art. 15 bis 21 DSGVO. Schreib dafür an die Adresse im <a href="#impressum">Impressum</a>. Außerdem
        kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren, etwa bei der in deinem Bundesland.
      </p>
      <p class="leise">Stand: {ANGABEN.stand}</p>
    {:else}
      <h2>Zugkraft</h2>
      <p>
        Zugkraft ist freie Software unter der GNU General Public License Version 3 oder neuer. Den vollständigen
        Quellcode gibt es auf <a href={QUELLCODE} target="_blank" rel="noopener">GitHub</a>, den Lizenztext
        <a href="/engine/COPYING.txt" target="_blank" rel="noopener">hier</a>.
      </p>

      <h2>Verwendete Software und Daten</h2>
      <ul class="liste">
        <li>
          <b><a href="https://github.com/lichess-org/chessground" target="_blank" rel="noopener">chessground</a></b>
          von Lichess, das Schachbrett. GPL-3.0 oder neuer.
        </li>
        <li>
          <b>Figurensatz cburnett</b> von Colin M. L. Burnett, über chessground. GPL-2.0 oder neuer.
        </li>
        <li>
          <b><a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noopener">Stockfish.js 19</a></b>
          von Nathan Rugg auf Grundlage von <a href="https://stockfishchess.org" target="_blank" rel="noopener">Stockfish</a>,
          die Engine. GPL-3.0.
        </li>
        <li>
          <b><a href="https://github.com/lichess-org/chess-openings" target="_blank" rel="noopener">chess-openings</a></b>
          von Lichess, die Namen der Eröffnungen. CC0, gemeinfrei.
        </li>
        <li>
          <b><a href="https://github.com/jhlywa/chess.js" target="_blank" rel="noopener">chess.js</a></b>, die Schachregeln.
          BSD-2-Clause.
          <details><summary>Lizenztext</summary><pre>{chessjsLizenz}</pre></details>
        </li>
        <li>
          <b><a href="https://github.com/open-spaced-repetition/ts-fsrs" target="_blank" rel="noopener">ts-fsrs</a></b>,
          der Wiederholungsplan. MIT.
          <details><summary>Lizenztext</summary><pre>{fsrsLizenz}</pre></details>
        </li>
        <li>
          <b><a href="https://svelte.dev" target="_blank" rel="noopener">Svelte</a></b>, die Oberfläche. MIT.
          <details><summary>Lizenztext</summary><pre>{svelteLizenz}</pre></details>
        </li>
      </ul>
    {/if}
  </div>
</div>

<style>
  .rechtliches {
    position: fixed;
    inset: 0;
    z-index: 50;
    overflow-y: auto;
    background: var(--grund);
    outline: none;
  }
  .spalte {
    max-width: 46rem;
    margin: 0 auto;
    padding: 1.25rem 1.25rem 3rem;
    line-height: 1.6;
  }
  .oben {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    position: sticky;
    top: 0;
    padding: 0.5rem 0;
    background: var(--grund);
    border-bottom: 1px solid var(--rand);
  }
  .wahl {
    display: flex;
    gap: 0.25rem;
  }
  .wahl a {
    padding: 0.35rem 0.75rem;
    border-radius: 999px;
    color: var(--text-leise);
    text-decoration: none;
  }
  .wahl a:hover {
    background: var(--flaeche-hover);
    color: var(--text);
  }
  .wahl a.aktiv {
    background: var(--akzent-dunkel);
    color: var(--text);
  }
  h1 {
    margin: 1.5rem 0 0.5rem;
    font-size: 1.6rem;
  }
  h2 {
    margin: 1.5rem 0 0.25rem;
    font-size: 1.05rem;
  }
  p,
  li {
    color: var(--text);
  }
  a {
    color: var(--akzent);
  }
  .kurz {
    padding: 0.75rem 1rem;
    border-radius: 10px;
    background: var(--flaeche-hoch);
  }
  .leise {
    color: var(--text-leise);
    font-size: 0.9rem;
  }
  .fehlt {
    color: var(--schlecht);
    font-weight: 600;
  }
  .liste {
    padding-left: 1.1rem;
  }
  .liste li {
    margin-bottom: 0.6rem;
  }
  details summary {
    cursor: pointer;
    color: var(--text-leise);
    font-size: 0.9rem;
  }
  pre {
    white-space: pre-wrap;
    font-size: 0.78rem;
    color: var(--text-leise);
    background: var(--flaeche);
    padding: 0.75rem;
    border-radius: 8px;
  }
</style>

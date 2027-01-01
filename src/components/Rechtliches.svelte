<!--
  Eigene Ansicht für Datenschutz und Lizenzen. Sie liegt über der App,
  damit Training und Brett beim Lesen erhalten bleiben. Erreichbar über
  #datenschutz und #lizenzen, Escape oder "Zurück" schließt sie.
  Ein Impressum gibt es nicht, weil Zugkraft ein kostenloses Hobbyprojekt ohne Werbung ist.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts" module>
  export type RechtsBereich = 'datenschutz' | 'lizenzen'
  export const RECHTS_BEREICHE: RechtsBereich[] = ['datenschutz', 'lizenzen']
</script>

<script lang="ts">
  import { ALTE_SEITE } from '../umzug'
  import { ANGABEN, QUELLCODE } from '../rechtliches/angaben'
  import { sprache, t } from '../sprache/sprache.svelte'
  import chessjsLizenz from '../../node_modules/chess.js/LICENSE?raw'
  import fsrsLizenz from '../../node_modules/ts-fsrs/LICENSE?raw'
  import svelteLizenz from '../../node_modules/svelte/LICENSE.md?raw'

  interface Props {
    bereich: RechtsBereich
    schliessen: () => void
  }

  let { bereich, schliessen }: Props = $props()

  const TITEL: Record<RechtsBereich, () => string> = {
    datenschutz: () => t('Datenschutz', 'Privacy'),
    lizenzen: () => t('Lizenzen', 'Licenses'),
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

{#snippet mail()}
  {#if ANGABEN.email}<a href={`mailto:${ANGABEN.email}`}>{ANGABEN.email}</a>{:else}<span class="fehlt">{t('[E-Mail-Adresse fehlt]', '[email address missing]')}</span>{/if}
{/snippet}

<div class="rechtliches" role="dialog" aria-modal="true" aria-labelledby="rechtliches-titel" tabindex="-1" bind:this={seite}>
  <div class="spalte">
    <div class="oben">
      <button type="button" class="zurueck" onclick={schliessen}>← {t('Zurück zur App', 'Back to the app')}</button>
      <nav class="wahl" aria-label={t('Rechtliches', 'Legal')}>
        {#each RECHTS_BEREICHE as b (b)}
          <a href={`#${b}`} class:aktiv={b === bereich} aria-current={b === bereich ? 'page' : undefined}>{TITEL[b]()}</a>
        {/each}
      </nav>
    </div>

    <h1 id="rechtliches-titel">{TITEL[bereich]()}</h1>

    {#if bereich === 'datenschutz' && sprache.aktuell === 'en'}
      <p class="hinweis-sprache" lang="en">
        This English text is a courtesy translation. Only the German version is legally binding.
      </p>
      <p class="kurz">
        In short: Zugkraft has no user accounts of its own, sets no cookies, uses no trackers and shows no ads. Your cards
        and repertoires stay in your browser.
      </p>

      <h2>Controller</h2>
      <p>
        {#if ANGABEN.name}{ANGABEN.name}, reachable{:else}Reachable{/if} by email at
        {@render mail()}.
      </p>

      {#if ALTE_SEITE}
      <h2>Hosting at Railway</h2>
      <p>
        The site is hosted by Railway Corporation in the USA. When you open it, the server stores technically necessary
        data in logs, such as your IP address, time, requested file and browser identifier. This serves the secure
        operation of the site. The legal basis is Art. 6(1)(f) GDPR. Because Railway is based in the USA, this data may be
        transferred there. This is based on the EU Commission's standard contractual clauses in the data processing
        agreement with Railway. More in
        <a href="https://railway.com/legal/privacy" target="_blank" rel="noopener">Railway's privacy policy</a>.
      </p>
      {:else}
      <h2>Hosting at GitHub Pages</h2>
      <p>
        The site is hosted by GitHub Pages. The provider is GitHub, Inc. in the USA, in the EU GitHub B.V. in the
        Netherlands. GitHub logs your IP address for security when you visit. This serves the secure operation of the
        site. The legal basis is Art. 6(1)(f) GDPR. The data may be transferred to the USA. GitHub is certified under the
        EU-U.S. Data Privacy Framework and also relies on the EU Commission's standard contractual clauses. More in
        <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener">GitHub's privacy statement</a>.
      </p>
      {/if}

      <h2>Storage in your browser</h2>
      <p>Zugkraft only stores what it needs to work, and only on your device:</p>
      <ul>
        <li><b>IndexedDB:</b> cards with their progress, repertoires, folders and chapters.</li>
        <li>
          <b>localStorage:</b> the Lichess access token after sign-in, the last chosen repertoire, the color theme, the training range,
          whether Stockfish is on, the chosen language, whether the welcome hint is closed, when you last saved a
          backup or postponed the reminder, from which move deviations count and which deviations you marked as on
          purpose.
        </li>
        <li><b>sessionStorage:</b> a check value that is only needed briefly during the Lichess sign-in, and a note if you want to go back to the import afterwards.</li>
        <li>
          <b>Cache Storage:</b> the files of the app itself, so that it also starts without internet. It contains no
          personal data.
        </li>
      </ul>
      <p>
        This data goes to nobody unless you export it yourself or send a repertoire to Lichess. Because the storage is
        needed for the functions you request, it needs no consent under § 25(2) no. 2 TDDDG. You can delete everything by
        signing out and clearing the site data in your browser.
        Once you have cards, Zugkraft asks the browser not to delete the data on its own. Some browsers such as Firefox
        ask for your permission.
      </p>

      <h2>Lichess</h2>
      <p>
        Some functions fetch data directly from Lichess in your browser: the Explorer and master theory from
        explorer.lichess.ovh, your games and studies, and creating a study on lichess.org. Lichess receives your IP address
        and, if you are signed in, your access token. The provider is Association Lichess, France. The
        <a href="https://lichess.org/privacy" target="_blank" rel="noopener">Lichess privacy policy</a> applies.
      </p>
      <p>
        Sign-in happens on the Lichess site. Zugkraft never sees your password and only asks for two permissions: read
        studies and write studies. The legal basis is Art. 6(1)(b) GDPR, because you use these functions yourself. You can
        revoke access at any time with “Sign out” or in your Lichess settings.
      </p>

      <h2>Stockfish</h2>
      <p>The engine runs entirely in your browser. No data is sent for it.</p>

      <h2>Your rights</h2>
      <p>
        You have the right of access, rectification, erasure, restriction of processing, data portability and objection
        under Art. 15 to 21 GDPR. Write to {@render mail()}. You can also complain to a data protection supervisory
        authority, for example the one in your state.
      </p>
      <p class="leise">As of: {ANGABEN.stand}</p>
    {:else if bereich === 'datenschutz'}
      <p class="kurz">
        Kurz gesagt: Zugkraft hat keine eigenen Benutzerkonten, setzt keine Cookies, nutzt keine Tracker und zeigt keine
        Werbung. Deine Karten und Repertoires bleiben in deinem Browser.
      </p>

      <h2>Verantwortlich</h2>
      <p>
        {#if ANGABEN.name}{ANGABEN.name}, erreichbar{:else}Erreichbar{/if} per E-Mail an
        {@render mail()}.
      </p>

      {#if ALTE_SEITE}
      <h2>Hosting bei Railway</h2>
      <p>
        Die Seite liegt bei der Railway Corporation in den USA. Beim Aufruf speichert der Server
        technisch nötige Angaben in Protokollen, etwa deine IP-Adresse, Zeitpunkt, aufgerufene Datei und Browserkennung.
        Das dient dem sicheren Betrieb der Seite. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Weil Railway in den USA
        sitzt, können diese Daten dorthin übermittelt werden. Grundlage dafür sind die Standardvertragsklauseln der
        EU-Kommission im Auftragsverarbeitungsvertrag mit Railway. Mehr steht in der
        <a href="https://railway.com/legal/privacy" target="_blank" rel="noopener">Datenschutzerklärung von Railway</a>.
      </p>
      {:else}
      <h2>Hosting bei GitHub Pages</h2>
      <p>
        Die Seite liegt bei GitHub Pages. Anbieter ist GitHub, Inc. in den USA, in der EU die GitHub B.V. in den
        Niederlanden. GitHub speichert beim Aufruf deine IP-Adresse aus Sicherheitsgründen. Das dient dem sicheren Betrieb
        der Seite. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Die Daten können in die USA übermittelt werden. GitHub
        ist nach dem EU-US Data Privacy Framework zertifiziert und stützt sich außerdem auf die Standardvertragsklauseln
        der EU-Kommission. Mehr steht in der
        <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener">Datenschutzerklärung von GitHub</a>.
      </p>
      {/if}

      <h2>Speicherung in deinem Browser</h2>
      <p>Zugkraft speichert nur, was es zum Funktionieren braucht, und zwar nur auf deinem Gerät:</p>
      <ul>
        <li><b>IndexedDB:</b> Lernkarten mit Lernstand, Repertoires, Ordner und Kapitel.</li>
        <li>
          <b>localStorage:</b> der Zugangsschlüssel von Lichess nach der Anmeldung, das zuletzt gewählte Repertoire, die Farbwelt, der
          Trainingsbereich, ob Stockfish an ist, die gewählte Sprache, ob der Einstiegshinweis geschlossen ist, wann
          du zuletzt eine Sicherung gespeichert oder die Erinnerung verschoben hast, ab welchem Zug Abweichungen zählen
          und welche Abweichungen du als Absicht markiert hast.
        </li>
        <li><b>sessionStorage:</b> ein Prüfwert, der nur während der Anmeldung bei Lichess kurz gebraucht wird, und ein Vermerk, falls du danach zum Import zurückwillst.</li>
        <li>
          <b>Cache Storage:</b> die Dateien der App selbst, damit sie auch ohne Internet startet. Darin stehen keine
          persönlichen Daten.
        </li>
      </ul>
      <p>
        Diese Daten gehen an niemanden, außer du exportierst sie selbst oder schickst ein Repertoire an Lichess. Weil der
        Speicher für die gewünschten Funktionen nötig ist, braucht er nach § 25 Abs. 2 Nr. 2 TDDDG keine Einwilligung.
        Löschen kannst du alles, indem du dich abmeldest und die Website-Daten in deinem Browser löschst. Sobald du
        Karten hast, bittet Zugkraft den Browser, die Daten nicht von selbst zu löschen. Manche Browser wie Firefox
        fragen dich dabei um Erlaubnis.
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
        Widerspruch nach Art. 15 bis 21 DSGVO. Schreib dafür an {@render mail()}. Außerdem
        kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren, etwa bei der in deinem Bundesland.
      </p>
      <p class="leise">Stand: {ANGABEN.stand}</p>
    {:else if sprache.aktuell === 'en'}
      <h2>Zugkraft</h2>
      <p>
        Zugkraft is free software under the GNU General Public License version 3 or later. The full source code is on
        <a href={QUELLCODE} target="_blank" rel="noopener">GitHub</a>, the license text
        <a href="./engine/COPYING.txt" target="_blank" rel="noopener">here</a>.
      </p>
      <p>
        Zugkraft is a private project. It uses the public API of
        <a href="https://lichess.org" target="_blank" rel="noopener">Lichess</a>, but it is not part of Lichess and is
        neither run nor reviewed by Lichess.
      </p>

      <h2>Software and data used</h2>
      <ul class="liste">
        <li>
          <b><a href="https://github.com/lichess-org/chessground" target="_blank" rel="noopener">chessground</a></b>
          by Lichess, the chessboard. GPL-3.0 or later.
        </li>
        <li>
          <b>cburnett piece set</b> by Colin M. L. Burnett, via chessground. The knight is also the app icon. GPL-2.0 or later.
        </li>
        <li>
          <b><a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noopener">Stockfish.js 19</a></b>
          by Nathan Rugg, based on <a href="https://stockfishchess.org" target="_blank" rel="noopener">Stockfish</a>,
          the engine. GPL-3.0.
        </li>
        <li>
          <b><a href="https://github.com/lichess-org/chess-openings" target="_blank" rel="noopener">chess-openings</a></b>
          by Lichess, the opening names. CC0, public domain.
        </li>
        <li>
          <b><a href="https://github.com/jhlywa/chess.js" target="_blank" rel="noopener">chess.js</a></b>, the chess rules.
          BSD-2-Clause.
          <details><summary>License text</summary><pre>{chessjsLizenz}</pre></details>
        </li>
        <li>
          <b><a href="https://github.com/open-spaced-repetition/ts-fsrs" target="_blank" rel="noopener">ts-fsrs</a></b>,
          the review schedule. MIT.
          <details><summary>License text</summary><pre>{fsrsLizenz}</pre></details>
        </li>
        <li>
          <b><a href="https://svelte.dev" target="_blank" rel="noopener">Svelte</a></b>, the interface. MIT.
          <details><summary>License text</summary><pre>{svelteLizenz}</pre></details>
        </li>
      </ul>
    {:else}
      <h2>Zugkraft</h2>
      <p>
        Zugkraft ist freie Software unter der GNU General Public License Version 3 oder neuer. Den vollständigen
        Quellcode gibt es auf <a href={QUELLCODE} target="_blank" rel="noopener">GitHub</a>, den Lizenztext
        <a href="./engine/COPYING.txt" target="_blank" rel="noopener">hier</a>.
      </p>
      <p>
        Zugkraft ist ein privates Projekt. Es nutzt die öffentliche Schnittstelle von
        <a href="https://lichess.org" target="_blank" rel="noopener">Lichess</a>, gehört aber nicht zu Lichess und wird
        von Lichess weder betrieben noch geprüft.
      </p>

      <h2>Verwendete Software und Daten</h2>
      <ul class="liste">
        <li>
          <b><a href="https://github.com/lichess-org/chessground" target="_blank" rel="noopener">chessground</a></b>
          von Lichess, das Schachbrett. GPL-3.0 oder neuer.
        </li>
        <li>
          <b>Figurensatz cburnett</b> von Colin M. L. Burnett, über chessground. Der Springer ist auch das App-Symbol. GPL-2.0 oder neuer.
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
  .leise,
  .hinweis-sprache {
    color: var(--text-leise);
    font-size: var(--schrift-text);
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
    font-size: var(--schrift-text);
  }
  pre {
    white-space: pre-wrap;
    font-size: var(--schrift-klein);
    color: var(--text-leise);
    background: var(--flaeche);
    padding: 0.75rem;
    border-radius: 8px;
  }
</style>

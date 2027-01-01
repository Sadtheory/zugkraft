<!--
  Hinweis auf der alten Adresse: Zugkraft ist umgezogen, der Lernstand kommt als Datei mit
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)
-->
<script lang="ts">
  import { t } from '../sprache/sprache.svelte'
  import { exportieren } from '../lernen/austausch'
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import { kartei } from '../lernen/kartei.svelte'
  import { sicherung } from '../lernen/sicherung.svelte'
  import { NEUE_ADRESSE } from '../umzug'

  let gespeichert = $state(false)

  function sichern() {
    exportieren(kartei.karten, { mappen: bibliothek.mappen, repertoires: bibliothek.repertoires })
    sicherung.gesichert()
    gespeichert = true
  }
</script>

{#if kartei.geladen}
  <section class="umzug" aria-label={t('Zugkraft ist umgezogen', 'Zugkraft has moved')}>
    <div>
      <h2>{t('Zugkraft ist umgezogen', 'Zugkraft has moved')}</h2>
      {#if kartei.karten.length}
        <p>
          {t(
            'Deine Karten liegen nur in diesem Browser und ziehen nicht von selbst mit. Speichere sie als Datei, öffne die neue Seite und wähle dort im Reiter „Training“ den Knopf „Sicherung einlesen“.',
            'Your cards are stored only in this browser and do not move by themselves. Save them to a file, open the new site and choose “Load backup” in the “Training” tab there.',
          )}
        </p>
      {:else}
        <p>{t('Neue Funktionen gibt es nur noch auf der neuen Seite.', 'New features only appear on the new site.')}</p>
      {/if}
      {#if gespeichert}<p class="gut" role="status">{t('Datei gespeichert. Öffne jetzt die neue Seite.', 'File saved. Now open the new site.')}</p>{/if}
    </div>
    <div class="knoepfe">
      {#if kartei.karten.length}
        <button type="button" class:primaer={!gespeichert} onclick={sichern}>{t('Karten speichern', 'Save cards')}</button>
      {/if}
      <a class="knopf" class:primaer={gespeichert || !kartei.karten.length} href={NEUE_ADRESSE}>{t('Neue Seite öffnen', 'Open the new site')}</a>
    </div>
  </section>
{/if}

<style>
  .umzug {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.9rem 1.5rem;
    margin: 1rem 1.5rem 0;
    padding: 1rem 1.2rem;
    border: 1px solid var(--akzent);
    border-radius: 12px;
  }
  .umzug > div:first-child {
    flex: 1 1 22rem;
  }
  h2 {
    margin: 0 0 0.3rem;
    font-size: 1.15rem;
    text-transform: none;
    letter-spacing: 0;
    color: inherit;
  }
  p {
    margin: 0;
    line-height: 1.5;
  }
  .gut {
    margin-top: 0.4rem;
    font-weight: 600;
  }
  .knoepfe {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
  }
  /* Sieht aus wie ein Knopf, bleibt aber ein Link, damit man ihn auch in einem neuen Tab öffnen kann */
  .knopf {
    padding: 0.5rem 0.9rem;
    border: 1px solid var(--rand);
    border-radius: 8px;
    color: inherit;
    text-decoration: none;
  }
  .knopf:hover {
    border-color: var(--akzent);
  }
  .knopf.primaer {
    border-color: var(--akzent);
    background: var(--akzent);
    color: var(--auf-akzent);
    font-weight: 600;
  }
  @media (max-width: 900px) {
    .umzug {
      margin: 0.8rem 0.9rem 0;
    }
  }
</style>

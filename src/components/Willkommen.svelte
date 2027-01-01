<!--
  Begrüßung für neue Nutzer: worum es geht und drei Wege zu den ersten Lernkarten.
  Am Computer steht sie im Reiter Training, am Handy über dem Brett.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)
-->
<script lang="ts">
  import { t } from '../sprache/sprache.svelte'

  interface Props {
    /** legt das Beispiel an und startet sofort die erste Runde */
    beispiel: () => void
    /** öffnet den Import einer Lichess-Studie oder PGN-Datei */
    studie: () => void
    /** erklärt unter dem Brett, wie man eigene Züge lernt */
    eigene: () => void
  }

  let { beispiel, studie, eigene }: Props = $props()
</script>

<div class="willkommen">
  <h2>{t('Trainiere deine Eröffnungen, bis du sie auswendig kannst', 'Train your openings until you know them by heart')}</h2>
  <p>{t('Zugkraft fragt deine Züge auf dem Brett ab. Was du kannst, kommt seltener dran, was du vergisst, öfter.', 'Zugkraft asks for your moves on the board. What you know comes up less often, what you forget comes up more.')}</p>
  <div class="wege">
    <button type="button" class="primaer" onclick={beispiel}>
      <strong>{t('Beispiel ausprobieren', 'Try an example')}</strong>
      <span>{t('Sieben Züge Italienisch für Weiß. Startet sofort, ohne Anmeldung.', 'Seven moves of the Italian Game for White. Starts right away, no sign-in.')}</span>
    </button>
    <button type="button" onclick={studie}>
      <strong>{t('Lichess-Studie importieren', 'Import a Lichess study')}</strong>
      <span>{t('Wenn du deine Eröffnungen schon gesammelt hast. Geht auch mit einer PGN-Datei.', 'If you already collected your openings. Also works with a PGN file.')}</span>
    </button>
    <button type="button" onclick={eigene}>
      <strong>{t('Eigene Züge eingeben', 'Enter your own moves')}</strong>
      <span>{t('Spiel deine Eröffnung auf dem Brett und lerne sie.', 'Play your opening on the board and learn it.')}</span>
    </button>
  </div>
</div>

<style>
  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.35rem;
    line-height: 1.25;
    text-wrap: balance;
  }
  p {
    margin: 0 0 1rem;
    color: var(--text-leise);
    font-size: var(--schrift-text);
  }
  .wege {
    display: grid;
    gap: 0.6rem;
  }
  .wege button {
    display: grid;
    gap: 0.15rem;
    padding: 0.7rem 0.9rem;
    text-align: left;
  }
  .wege strong {
    font-size: 1rem;
  }
  .wege span {
    font-size: var(--schrift-neben);
    font-weight: 400;
    line-height: 1.35;
  }
  .wege button:not(.primaer) span {
    color: var(--text-leise);
  }
</style>

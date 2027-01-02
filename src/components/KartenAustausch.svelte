<!--
  Lernkarten als Datei sichern oder aus einer Datei übernehmen
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { mehrzahl, t } from '../sprache/sprache.svelte'
  import { kartei } from '../lernen/kartei.svelte'
  import { einlesen, exportieren } from '../lernen/austausch'
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import { sicherung } from '../lernen/sicherung.svelte'

  /** Ohne Karten gibt es nichts zu sichern, dann bleibt nur das Einlesen */
  let { knapp = false }: { knapp?: boolean } = $props()

  let dateiwahl = $state<HTMLInputElement | null>(null)
  let meldung = $state<{ text: string; art: 'gut' | 'schlecht' } | null>(null)
  let details = $state<string[]>([])
  let laeuft = $state(false)

  function sichern() {
    exportieren(kartei.karten, { mappen: bibliothek.mappen, repertoires: bibliothek.repertoires })
    sicherung.gesichert()
    meldung = { text: t(`${kartei.karten.length} Karten und ${bibliothek.repertoires.length} Repertoires als Datei gespeichert.`, `${kartei.karten.length} cards and ${bibliothek.repertoires.length} repertoires saved to a file.`), art: 'gut' }
    details = []
  }

  function anzahl(n: number, eins: string, mehr: string): string {
    return `${n} ${n === 1 ? eins : mehr}`
  }

  async function dateiGewaehlt(ereignis: Event) {
    const eingabe = ereignis.currentTarget as HTMLInputElement
    const datei = eingabe.files?.[0]
    eingabe.value = ''
    if (!datei) return
    laeuft = true
    meldung = null
    details = []
    try {
      if (!kartei.geladen) await kartei.laden()
      const { karten, fehlerhaft, bibliothek: daten } = await einlesen(datei)
      // Erst Ordner und Repertoires, dann die Karten, damit sie gleich ihren Platz finden
      const ausgelassen = daten ? await bibliothek.zusammenfuehren(daten.mappen, daten.repertoires, karten) : undefined
      const e = await kartei.importieren(karten, new Set(daten?.repertoires.flatMap((r) => r.kartenIds)), ausgelassen)
      const teile = [
        mehrzahl(e.neu, 'neue Karte', 'neue Karten', 'new card', 'new cards'),
        e.aktualisiert ? t(`${e.aktualisiert} mit neuerem Lernstand`, `${e.aktualisiert} with newer progress`) : '',
        e.unveraendert ? t(`${e.unveraendert} schon aktuell`, `${e.unveraendert} already up to date`) : '',
      ].filter(Boolean)
      meldung = { text: t(`Import fertig: ${teile.join(', ')}.`, `Import done: ${teile.join(', ')}.`), art: 'gut' }
      if (e.abweichend) {
        details.push(
          t(
            `${anzahl(e.abweichend, 'Karte wurde', 'Karten wurden')} übersprungen, weil du in derselben Stellung oder auf dem Weg dorthin schon einen anderen Zug lernst.`,
            `${mehrzahl(e.abweichend, '', '', 'card was', 'cards were')} skipped because you already learn a different move in the same position or on the way there.`,
          ),
        )
      }
      if (fehlerhaft.length) {
        details.push(
          t(
            `${anzahl(fehlerhaft.length, 'Karte war', 'Karten waren')} fehlerhaft und wurde${fehlerhaft.length === 1 ? '' : 'n'} nicht übernommen:`,
            `${mehrzahl(fehlerhaft.length, '', '', 'card was', 'cards were')} invalid and not imported:`,
          ),
        )
        details.push(...fehlerhaft.slice(0, 5))
        if (fehlerhaft.length > 5) details.push(t(`und ${fehlerhaft.length - 5} weitere`, `and ${fehlerhaft.length - 5} more`))
      }
    } catch (f) {
      meldung = { text: (f as Error).message, art: 'schlecht' }
    } finally {
      laeuft = false
    }
  }
</script>

<section class="austausch">
  {#if knapp}
  <p class="leise">{t('Du nutzt Zugkraft schon auf einem anderen Gerät oder unter der alten Adresse? Lies hier deine Sicherung ein.', 'Already using Zugkraft on another device or at the old address? Load your backup here.')}</p>
  {:else}
  <h3>{t('Sichern und übertragen', 'Back up and transfer')}</h3>
  <p class="leise">{t('Speichere deine Karten samt Lernstand als Datei und lies sie auf einem anderen Gerät oder in einem anderen Browser wieder ein.', 'Save your cards with their progress to a file and load them on another device or in another browser.')}</p>
  {/if}
  <div class="knoepfe">
    {#if !knapp}<button type="button" onclick={sichern}>↓ {t('Sicherung speichern', 'Save backup')}</button>{/if}
    <button type="button" onclick={() => dateiwahl?.click()} disabled={laeuft}>↑ {t('Sicherung einlesen', 'Load backup')}</button>
    <input bind:this={dateiwahl} type="file" accept="application/json,.json" onchange={dateiGewaehlt} hidden />
  </div>
  {#if meldung}
    <p class="meldung {meldung.art}">{meldung.text}</p>
  {/if}
  {#if details.length}
    <ul class="details">
      {#each details as zeile, i (i)}
        <li>{zeile}</li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .austausch {
    margin-top: 1.5rem;
    padding-top: 1.2rem;
    border-top: 1px solid var(--rand);
  }
  h3 {
    font-size: var(--schrift-klein);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
    margin: 0 0 0.4rem;
  }
  .leise {
    color: var(--text-leise);
    font-size: var(--schrift-neben);
    margin: 0 0 0.7rem;
  }
  .knoepfe {
    display: flex;
    gap: 0.5rem;
  }
  .knoepfe button {
    flex: 1;
  }
  .meldung {
    margin: 0.7rem 0 0;
    font-size: var(--schrift-text);
  }
  .meldung.gut {
    color: var(--gut);
  }
  .meldung.schlecht {
    color: var(--schlecht);
  }
  .details {
    margin: 0.4rem 0 0;
    padding-left: 1.1rem;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
</style>

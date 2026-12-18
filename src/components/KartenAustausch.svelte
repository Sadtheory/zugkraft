<!--
  Lernkarten als Datei sichern oder aus einer Datei übernehmen
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { kartei } from '../lernen/kartei.svelte'
  import { einlesen, exportieren } from '../lernen/austausch'
  import { bibliothek } from '../lernen/bibliothek.svelte'

  let dateiwahl = $state<HTMLInputElement | null>(null)
  let meldung = $state<{ text: string; art: 'gut' | 'schlecht' } | null>(null)
  let details = $state<string[]>([])
  let laeuft = $state(false)

  function sichern() {
    exportieren(kartei.karten, { mappen: bibliothek.mappen, repertoires: bibliothek.repertoires })
    meldung = { text: `${kartei.karten.length} Karten und ${bibliothek.repertoires.length} Repertoires als Datei gespeichert.`, art: 'gut' }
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
      if (daten) await bibliothek.zusammenfuehren(daten.mappen, daten.repertoires)
      const e = await kartei.importieren(karten, new Set(daten?.repertoires.flatMap((r) => r.kartenIds)))
      const teile = [
        anzahl(e.neu, 'neue Karte', 'neue Karten'),
        e.aktualisiert ? `${e.aktualisiert} mit neuerem Lernstand` : '',
        e.unveraendert ? `${e.unveraendert} schon aktuell` : '',
      ].filter(Boolean)
      meldung = { text: `Import fertig: ${teile.join(', ')}.`, art: 'gut' }
      if (e.abweichend) {
        details.push(
          `${anzahl(e.abweichend, 'Karte wurde', 'Karten wurden')} übersprungen, weil du in derselben Stellung schon einen anderen Zug lernst.`,
        )
      }
      if (fehlerhaft.length) {
        details.push(`${anzahl(fehlerhaft.length, 'Karte war', 'Karten waren')} fehlerhaft und wurde${fehlerhaft.length === 1 ? '' : 'n'} nicht übernommen:`)
        details.push(...fehlerhaft.slice(0, 5))
        if (fehlerhaft.length > 5) details.push(`und ${fehlerhaft.length - 5} weitere`)
      }
    } catch (f) {
      meldung = { text: (f as Error).message, art: 'schlecht' }
    } finally {
      laeuft = false
    }
  }
</script>

<section class="austausch">
  <h3>Sichern und übertragen</h3>
  <p class="leise">Speichere deine Karten samt Lernstand als Datei und lies sie auf einem anderen Gerät oder in einem anderen Browser wieder ein.</p>
  <div class="knoepfe">
    <button type="button" onclick={sichern} disabled={!kartei.karten.length}>↓ Exportieren</button>
    <button type="button" onclick={() => dateiwahl?.click()} disabled={laeuft}>↑ Importieren</button>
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
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
    margin: 0 0 0.4rem;
  }
  .leise {
    color: var(--text-leise);
    font-size: 0.85rem;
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
    font-size: 0.88rem;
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
    font-size: 0.82rem;
    color: var(--text-leise);
  }
</style>

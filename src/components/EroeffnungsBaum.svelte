<!--
  Eröffnungsbaum in der linken Spalte: Lichess-Namen der gespielten Linien als Baum
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { mehrzahl, t } from '../sprache/sprache.svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import {
    aktuellerName,
    baueNamensbaum,
    ladeNamensliste,
    stellungenVorrechnen,
    type Namensknoten,
    type Namensliste,
    type Zugknoten,
  } from '../lernen/namensbaum'
  import { zugMitNummer } from '../repertoire/baum'

  let {
    wurzel,
    linie,
    leerText,
    gesperrt = false,
    waehle,
  }: {
    /** Zugbaum, aus dem die Namen kommen, null zeigt den Leertext */
    wurzel: Zugknoten | null
    /** die Linie auf dem Brett, ihr Name wird hervorgehoben */
    linie: string[]
    leerText: string
    /** im Training keine Sprünge, sonst wäre die Lösung zu sehen */
    gesperrt?: boolean
    waehle: (pfad: string[]) => void
  } = $props()

  let namen = $state.raw<Namensliste | null>(null)
  ladeNamensliste().then((n) => (namen = n))

  /** der Zugbaum, dessen Stellungen schon vorgerechnet sind */
  let bereit = $state.raw<Zugknoten | null>(null)
  $effect(() => {
    const neu = wurzel
    if (!neu) return void (bereit = null)
    let gilt = true
    void stellungenVorrechnen(neu, () => gilt).then((fertig) => {
      if (fertig) bereit = neu
    })
    return () => (gilt = false)
  })
  const baum = $derived(namen && bereit ? baueNamensbaum(bereit, namen) : null)
  const aktuell = $derived(baum ? aktuellerName(baum, linie) : null)

  /** Schlüssel eines Knotens ist sein Pfad, Namen können sich in Zweigen wiederholen */
  const schluessel = (k: Namensknoten) => k.pfad.join(' ')
  /** von Hand auf- oder zugeklappte Knoten, abweichend vom Standard */
  const umgeschaltet = new SvelteSet<string>()

  function aufSpur(k: Namensknoten): boolean {
    return k.pfad.length <= linie.length && k.pfad.every((z, i) => linie[i] === z)
  }
  /** Standard: die oberen zwei Ebenen und die Namen der Linie auf dem Brett sind offen */
  function offen(k: Namensknoten, tiefe: number): boolean {
    const standard = tiefe <= 1 || aufSpur(k)
    return umgeschaltet.has(schluessel(k)) ? !standard : standard
  }
  function umschalten(k: Namensknoten) {
    const s = schluessel(k)
    if (umgeschaltet.has(s)) umgeschaltet.delete(s)
    else umgeschaltet.add(s)
  }
</script>

{#snippet zweig(knoten: Namensknoten[], tiefe: number)}
  <ul class="zweig" class:oben={tiefe === 0}>
    {#each knoten as k (schluessel(k))}
      {@const auf = k.kinder.length > 0 && offen(k, tiefe)}
      <li>
        <div class="zeile" class:aktiv={k === aktuell} class:spur={k !== aktuell && aufSpur(k)}>
          {#if k.kinder.length}
            <button
              type="button"
              class="klapp"
              aria-expanded={auf}
              aria-label={auf ? t(`${k.kurz} zuklappen`, `Collapse ${k.kurz}`) : t(`${k.kurz} aufklappen`, `Expand ${k.kurz}`)}
              onclick={() => umschalten(k)}>{auf ? '▾' : '▸'}</button
            >
          {:else}
            <span class="klapp blatt" aria-hidden="true">•</span>
          {/if}
          <!-- Nur der Name, die Züge stehen rechts im Zugbaum. Der Tooltip nennt den Zug. -->
          <button type="button" class="name" title="{k.name} · {t('ab', 'from')} {zugMitNummer(k.pfad)}" disabled={gesperrt} onclick={() => waehle(k.pfad)}>
            <span class="text">{k.kurz}</span>
          </button>
          <span class="zahl" title={mehrzahl(k.linien, 'Linie', 'Linien', 'line', 'lines')}>{k.linien}</span>
        </div>
        {#if auf}{@render zweig(k.kinder, tiefe + 1)}{/if}
      </li>
    {/each}
  </ul>
{/snippet}

{#if !wurzel || (baum && !baum.kinder.length)}
  <p class="leise">{leerText}</p>
{:else if !baum}
  <p class="leise">{t('Lade Eröffnungsnamen …', 'Loading opening names …')}</p>
{:else}
  <nav class="baum" aria-label={t('Eröffnungen', 'Openings')}>{@render zweig(baum.kinder, 0)}</nav>
{/if}

<style>
  .baum {
    max-height: 50vh;
    overflow-y: auto;
    margin: 0 -0.4rem;
    padding: 0 0.4rem;
  }
  .zweig {
    list-style: none;
    margin: 0;
    padding: 0 0 0 0.6rem;
    border-left: 1px solid var(--rand);
    margin-left: 0.45rem;
  }
  .zweig.oben {
    padding-left: 0;
    border-left: none;
    margin-left: 0;
  }
  .zweig:not(.oben) > li {
    position: relative;
  }
  /* waagrechter Strich vom senkrechten Ast zum Eintrag */
  .zweig:not(.oben) > li::before {
    content: '';
    position: absolute;
    left: -0.6rem;
    top: 0.95rem;
    width: 0.45rem;
    border-top: 1px solid var(--rand);
  }
  .zeile {
    display: grid;
    grid-template-columns: 1.1rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.2rem;
    border-radius: 6px;
    padding: 0.05rem 0.2rem 0.05rem 0;
  }
  .zeile.spur .text {
    color: var(--text);
    font-weight: 600;
  }
  .zeile.aktiv {
    background: color-mix(in srgb, var(--akzent) 18%, transparent);
  }
  .zeile.aktiv .text {
    color: var(--text);
    font-weight: 700;
  }
  .klapp {
    font: inherit;
    font-size: var(--schrift-klein);
    color: var(--text-leise);
    background: none;
    border: none;
    padding: 0;
    width: 1.1rem;
    height: 1.4rem;
    cursor: pointer;
  }
  .klapp.blatt {
    display: grid;
    place-items: center;
    cursor: default;
    color: var(--text-sehr-leise);
  }
  .name {
    font: inherit;
    text-align: left;
    background: none;
    border: none;
    padding: 0.15rem 0.2rem;
    border-radius: 4px;
    color: var(--text-leise);
    cursor: pointer;
    line-height: 1.25;
  }
  .name:hover:not(:disabled) .text {
    color: var(--text);
  }
  .name:disabled {
    cursor: default;
  }
  .text {
    font-size: var(--schrift-neben);
    overflow-wrap: anywhere;
  }
  .zahl {
    font-size: var(--schrift-klein);
    color: var(--text-sehr-leise);
    font-variant-numeric: tabular-nums;
  }
  .leise {
    color: var(--text-leise);
    font-size: var(--schrift-text);
    margin: 0;
  }
</style>

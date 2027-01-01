<!--
  Liniennetz: zeigt einen Zugbaum wie einen Netzplan. Große Halte sind eigene Züge,
  kleine die des Gegners, gefüllte sind fällig. Die Anordnung rechnet repertoire/netz.ts aus.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.6 (Anthropic)
-->
<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity'
  import { t } from '../sprache/sprache.svelte'
  import { zugMitNummer, type Knoten } from '../repertoire/baum'
  import { familienFarbe } from '../repertoire/familie'
  import { abzweigeZu, aufWeg, baueNetz } from '../repertoire/netz'
  import { kurzeFen } from '../repertoire/typen'
  import { fenNach, GRUNDSTELLUNG, ladeNamensliste, type Namensliste } from '../lernen/namensbaum'

  interface Props {
    wurzel: Knoten
    /** Stellung auf dem Brett, Züge mit Leerzeichen verbunden */
    aktiv?: string
    jetzt: Date
    /** ohne diese Funktion ist das Netz nur ein Bild */
    waehlen?: (pfad: string[]) => void
    /** Im Training: fällige Züge erscheinen als "?", sonst wäre die Lösung zu sehen */
    geheim?: boolean
    /** in der Partie gespielter Zug, der nach diesem Halt vom Netz abweicht */
    umweg?: { nach: string; san: string } | null
    /** Rückblick nach einer Runde: diese Züge waren falsch und tragen ein Kreuz */
    fehler?: ReadonlySet<string> | null
  }

  let { wurzel, aktiv = '', jetzt, waehlen, geheim = false, umweg = null, fehler = null }: Props = $props()

  const vonHand = new SvelteSet<string>()
  const faellig = (k: Knoten) => !fehler && !!k.karte && new Date(k.karte.fsrs.due) <= jetzt
  const verdeckt = (k: Knoten) => geheim && faellig(k)

  const falsch = (k: Knoten) => !!fehler?.has(k.pfad.join(' '))

  const offen = $derived(fehler ? new Set([...vonHand, ...abzweigeZu(wurzel, fehler)]) : vonHand)
  const netz = $derived(baueNetz(wurzel, umweg?.nach ?? aktiv, offen, (k) => verdeckt(k) || falsch(k)))
  const abzweig = $derived(umweg ? netz.halte.find((h) => h.schluessel === umweg.nach) : undefined)

  let namen = $state.raw<Namensliste | null>(null)
  void ladeNamensliste().then((n) => (namen = n))

  /** Lichess-Name am Ende einer Linie, ohne den Teil vor dem Doppelpunkt, den zeigt schon die Farbe */
  function endname(schluessel: string): string {
    if (!namen || geheim) return ''
    let fen: string | null = GRUNDSTELLUNG
    let name = ''
    for (const san of schluessel.split(' ')) {
      fen = fenNach(fen, san)
      if (!fen) break
      name = namen[kurzeFen(fen)] ?? name
    }
    const kurz = name.split(': ').slice(1).join(': ') || name
    return kurz.length > 30 ? `${kurz.slice(0, 29).trimEnd()}…` : kurz
  }
  const enden = $derived(netz.enden.map((e) => ({ ...e, name: endname(e.schluessel) })))

  const breite = $derived(Math.max(netz.breite, abzweig ? abzweig.x + 130 : 0, ...enden.map((e) => e.x + e.name.length * 8 + 8)))
  const hoehe = $derived(Math.max(netz.hoehe, abzweig ? abzweig.y + 44 : 0))

  function beschriftung(k: Knoten): string {
    if (!k.pfad.length) return t('Grundstellung', 'Starting position')
    const zug = verdeckt(k) ? t('Zug, der heute dran ist', 'Move due today') : zugMitNummer(k.pfad)
    if (falsch(k)) return `${zug}, ${t('war falsch', 'was wrong')}`
    return faellig(k) && !geheim ? `${zug}, ${t('fällig', 'due')}` : zug
  }

  function klick(k: Knoten) {
    // Ein verdeckter Zug stellt nur die Frage aufs Brett, nicht die Antwort
    waehlen?.(verdeckt(k) ? k.pfad.slice(0, -1) : k.pfad)
  }

  function taste(e: KeyboardEvent, tun: () => void) {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    e.stopPropagation()
    tun()
  }

  // Der Halt am Brett bleibt im Bild. Es bewegt sich nur das Netz, nicht die Seite.
  let rahmen = $state<HTMLElement | null>(null)
  $effect(() => {
    const ziel = netz.halte.find((h) => h.schluessel === (umweg?.nach ?? aktiv))
    if (!rahmen || !ziel || !rahmen.clientWidth) return
    const mass = rahmen.scrollWidth / breite
    const x = ziel.x * mass
    const rand = 90
    if (x < rahmen.scrollLeft + rand || x > rahmen.scrollLeft + rahmen.clientWidth - rand) rahmen.scrollLeft = x - rahmen.clientWidth / 2
    // Am Computer scrollt die rechte Spalte mit. Am Handy bleibt die Seite stehen, sonst verschwindet das Brett.
    let spalte = rahmen.parentElement
    while (spalte && !/auto|scroll/.test(getComputedStyle(spalte).overflowY)) spalte = spalte.parentElement
    if (!spalte || spalte === document.documentElement || spalte === document.body) return
    const oben = rahmen.getBoundingClientRect().top + ziel.y * mass - spalte.getBoundingClientRect().top
    if (!umweg && aktiv && (oben < 50 || oben > spalte.clientHeight - 40)) spalte.scrollTop += oben - spalte.clientHeight / 2
  })

  // Ein weicher Rand zeigt, auf welcher Seite das Netz weitergeht
  let mehrLinks = $state(false)
  let mehrRechts = $state(false)
  function raenderPruefen() {
    if (!rahmen) return
    mehrLinks = rahmen.scrollLeft > 4
    mehrRechts = rahmen.scrollLeft + rahmen.clientWidth < rahmen.scrollWidth - 4
  }
  $effect(() => {
    void breite
    if (!rahmen) return
    raenderPruefen()
    const waechter = new ResizeObserver(raenderPruefen)
    waechter.observe(rahmen)
    return () => waechter.disconnect()
  })

  // Mit der Maus ziehen verschiebt das Netz, am Handy geht das von selbst mit dem Finger
  let zug: { x: number; links: number } | null = null
  let gezogen = false
  function anfassen(e: PointerEvent) {
    gezogen = false
    if (e.pointerType !== 'mouse' || e.button !== 0 || !rahmen) return
    zug = { x: e.clientX, links: rahmen.scrollLeft }
  }
  function ziehen(e: PointerEvent) {
    if (!zug || !rahmen) return
    const dx = e.clientX - zug.x
    if (Math.abs(dx) > 5) gezogen = true
    if (!gezogen) return
    rahmen.scrollLeft = zug.links - dx
  }
  /** Nach dem Ziehen soll der Halt unter der Maus nicht anspringen */
  function klickSchlucken(e: MouseEvent) {
    if (!gezogen) return
    gezogen = false
    e.stopPropagation()
    e.preventDefault()
  }
</script>

<svelte:window onpointermove={ziehen} onpointerup={() => (zug = null)} onpointercancel={() => (zug = null)} />

<div class="netz" class:mehrlinks={mehrLinks} class:mehrrechts={mehrRechts} bind:this={rahmen} onscroll={raenderPruefen} onpointerdown={anfassen} onclickcapture={klickSchlucken} role="presentation">
  <svg
    viewBox="0 0 {breite} {hoehe}"
    style="width: {breite / 16}rem; height: {hoehe / 16}rem"
    role="group"
    aria-label={t('Liniennetz', 'Line map')}
  >
    <!-- Rückwärts, damit an gemeinsamen Strecken die obere Linie über der unteren liegt -->
    {#each [...netz.strecken].reverse() as s (s.schluessel)}
      <path
        d={s.d}
        style="stroke: {familienFarbe(s.farbe)}"
        class:weg={!umweg && !!aktiv && aufWeg(s.schluessel, aktiv)}
        class:matt={!!umweg && !aufWeg(s.schluessel, umweg.nach)}
      />
    {/each}

    {#if umweg && abzweig}
      <path class="umweg" d="M{abzweig.x} {abzweig.y}l22 24H{abzweig.x + 54}" />
      <circle class="umweghalt" cx={abzweig.x + 62} cy={abzweig.y + 24} r="6" />
      <text class="umwegzug" x={abzweig.x + 74} y={abzweig.y + 29}>{umweg.san}</text>
    {/if}

    {#each netz.halte as h (h.schluessel)}
      {@const k = h.knoten}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <g
        class="halt"
        class:eigen={k.eigener}
        class:faellig={faellig(k)}
        class:falsch={falsch(k)}
        class:hier={h.schluessel === (umweg?.nach ?? aktiv) && (!!aktiv || !!umweg)}
        class:fest={!waehlen}
        class:matt={!!umweg && !aufWeg(h.schluessel, umweg.nach)}
        data-zug={h.schluessel}
        role={waehlen ? 'button' : 'img'}
        tabindex={waehlen ? 0 : undefined}
        aria-label={beschriftung(k)}
        onclick={() => klick(k)}
        onkeydown={(e) => taste(e, () => klick(k))}
      >
        <!-- Unsichtbar und größer als der Halt, damit man ihn auch mit dem Finger trifft -->
        <rect class="flaeche" x={h.x - 27} y={h.y - 30} width="54" height="42" />
        <circle cx={h.x} cy={h.y} r={k.eigener || h.schluessel === aktiv ? 9 : 5} />
        {#if falsch(k)}<path class="kreuz" d="M{h.x - 3.5} {h.y - 3.5}l7 7m0 -7l-7 7" />{/if}
        <text x={h.x} y={h.y - 15} text-anchor="middle">{k.pfad.length ? (verdeckt(k) ? '?' : k.san) : t('Start', 'Start')}</text>
      </g>
      {#if h.versteckt}
        <g
          class="mehr"
          role="button"
          tabindex="0"
          aria-label={t(`${h.versteckt} weitere ${h.versteckt === 1 ? 'Linie' : 'Linien'} nach ${beschriftung(k)} zeigen`, `Show ${h.versteckt} more ${h.versteckt === 1 ? 'line' : 'lines'} after ${beschriftung(k)}`)}
          onclick={() => vonHand.add(h.schluessel)}
          onkeydown={(e) => taste(e, () => vonHand.add(h.schluessel))}
        >
          <rect x={h.x - 15} y={h.y + 10} width="30" height="17" rx="8.5" />
          <text x={h.x} y={h.y + 23.5} text-anchor="middle">+{h.versteckt}</text>
        </g>
      {/if}
    {/each}

    {#each netz.falten as f (f.schluessel)}
      {@const dran = f.knoten.some(faellig)}
      <g
        class="falte"
        class:dran
        role="button"
        tabindex="0"
        aria-label={t(`${f.knoten.length} Züge aufklappen`, `Expand ${f.knoten.length} moves`) + (dran ? `, ${t('fällig', 'due')}` : '')}
        onclick={() => vonHand.add(f.schluessel)}
        onkeydown={(e) => taste(e, () => vonHand.add(f.schluessel))}
      >
        <rect x={f.x} y={f.y - 13} width={f.breite} height="26" rx="13" />
        <text x={f.x + f.breite / 2} y={f.y + 5} text-anchor="middle">{f.knoten.length} {t('Züge', 'moves')}</text>
      </g>
    {/each}

    {#each enden as e (e.schluessel)}
      {#if e.name}<text class="ziel" class:matt={!!umweg} x={e.x} y={e.y + 5}>{e.name}</text>{/if}
    {/each}
  </svg>
</div>
{#if vonHand.size}
  <button type="button" class="zuklappen" onclick={() => vonHand.clear()}>{t('Wieder einklappen', 'Collapse again')}</button>
{/if}

<style>
  .netz {
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    cursor: grab;
  }
  .netz.mehrlinks {
    --links: 2.5rem;
  }
  .netz.mehrrechts {
    --rechts: 2.5rem;
  }
  .netz.mehrlinks,
  .netz.mehrrechts {
    mask-image: linear-gradient(to right, transparent, #000 var(--links, 0rem), #000 calc(100% - var(--rechts, 0rem)), transparent);
  }
  .netz:active {
    cursor: grabbing;
  }
  svg {
    display: block;
    user-select: none;
  }
  text {
    font-size: 15px;
    font-weight: 600;
    fill: var(--text-leise);
  }
  path {
    fill: none;
    stroke-width: 6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  path.weg {
    stroke-width: 9;
  }
  .matt {
    opacity: 0.45;
  }
  .flaeche {
    fill: transparent;
  }
  .halt {
    cursor: pointer;
  }
  .halt.fest {
    cursor: inherit;
  }
  .halt circle {
    fill: var(--flaeche);
    stroke: var(--text);
    stroke-width: 2.5;
  }
  .halt.eigen text {
    font-weight: 800;
    fill: var(--text);
  }
  .halt.faellig circle {
    fill: var(--text);
  }
  .halt.falsch circle {
    fill: var(--schlecht);
  }
  .halt.falsch text {
    fill: var(--schlecht);
  }
  .halt .kreuz {
    stroke: var(--flaeche);
    stroke-width: 2.5;
    pointer-events: none;
  }
  .halt.hier circle {
    fill: var(--akzent);
  }
  /* Browser umranden SVG-Elemente auch nach einem Mausklick. Die Tastatur zeigt den Fokus am dickeren Rand. */
  .halt:focus,
  .mehr:focus,
  .falte:focus {
    outline: none;
  }
  .halt:not(.fest):hover circle,
  .halt:focus-visible circle {
    stroke-width: 5;
  }
  .mehr,
  .falte {
    cursor: pointer;
  }
  .mehr rect,
  .falte rect {
    fill: var(--flaeche-hoch);
    stroke: var(--rand-hell);
    stroke-width: 1.5;
  }
  .mehr text {
    font-size: 14px;
    fill: var(--text);
  }
  .falte text {
    font-size: 14px;
    fill: var(--text);
  }
  .falte.dran rect {
    stroke: var(--text);
    stroke-width: 2.5;
  }
  .mehr:hover rect,
  .mehr:focus-visible rect,
  .falte:hover rect,
  .falte:focus-visible rect {
    stroke: var(--akzent);
    stroke-width: 3;
  }
  .ziel {
    fill: var(--text);
  }
  .umweg {
    stroke: var(--text);
    stroke-width: 5;
    stroke-dasharray: 1 10;
  }
  .umweghalt {
    fill: var(--text);
  }
  .umwegzug {
    font-weight: 800;
    fill: var(--schlecht);
  }
  .zuklappen {
    margin-top: 0.5rem;
    padding: 0.3rem 0.7rem;
    font-size: var(--schrift-neben);
  }
</style>

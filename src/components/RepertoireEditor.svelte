<!--
  Repertoire-Editor: zeigt das Repertoire einer Farbe als Zugbaum und gleicht ihn
  mit der Linie auf dem Brett ab. Neue Züge übernehmen, Züge ersetzen, Zweige löschen.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { farbeText, mehrzahl, nameAnzeige, sprache, t } from '../sprache/sprache.svelte'
  import { tick, untrack } from 'svelte'
  import type Schachbrett from './Schachbrett.svelte'
  import BaumZweig from './BaumZweig.svelte'
  import Liniennetz from './Liniennetz.svelte'
  import NetzFenster from './NetzFenster.svelte'
  import { baumansicht } from '../baumansicht.svelte'
  import { familienFarbe, familienIm, familienName, nurFamilie } from '../repertoire/familie'
  import Bibliothek from './Bibliothek.svelte'
  import RepertoireImport from './RepertoireImport.svelte'
  import RepertoireDieb from './RepertoireDieb.svelte'
  import { kartei } from '../lernen/kartei.svelte'
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import { baueNamensbaum, ladeNamensliste, stellungenVorrechnen, type Namensliste } from '../lernen/namensbaum'
  import { kartenAusLinie, linieText } from '../repertoire/karten'
  import { beginntMit, kapitelVorschlaege } from '../repertoire/kapitel'
  import {
    anzahlLinien,
    baueBaum,
    findeKnoten,
    kartenAbZug,
    kartenImZweig,
    pruefeLinie,
    tiefe,
    zugMitNummer,
    type Konflikt,
  } from '../repertoire/baum'
  import { ausRepertoireBaum, kapitelMeldung, repertoireExportieren } from '../repertoire/pgnExport'
  import LichessStudie from './LichessStudie.svelte'
  import { kurzeFen, type Farbe, type Kapitel } from '../repertoire/typen'
  import { Chess } from 'chess.js'

  interface Props {
    brett: ReturnType<typeof Schachbrett> | null
    /** Züge auf dem Brett */
    verlauf: string[]
    /** true, wenn die Züge auf dem Brett ab der Grundstellung gespielt wurden */
    vomStart: boolean
  }

  let { brett, verlauf, vomStart }: Props = $props()

  let meldung = $state<string | null>(null)
  let importOffen = $state(false)
  let baumElement = $state<HTMLElement | null>(null)
  /** Bis zu so vielen Kapiteln steht jedes als Knopf da */
  const KNOEPFE_BIS = 6
  let importElement = $state<HTMLElement | null>(null)
  let diebOffen = $state(false)

  /** Öffnet den Import, etwa vom leeren Training aus */
  export async function importZeigen() {
    diebOffen = false
    studieOffen = false
    importOffen = true
    await tick()
    if (!importElement) return
    // Am Computer scrollt nur die rechte Spalte, damit das Brett stehen bleibt. Am Handy scrollt die Seite.
    let spalte = importElement.parentElement
    while (spalte && !/auto|scroll/.test(getComputedStyle(spalte).overflowY)) spalte = spalte.parentElement
    if (spalte && spalte !== document.documentElement && spalte !== document.body) {
      spalte.scrollTop += importElement.getBoundingClientRect().top - spalte.getBoundingClientRect().top - 12
    } else {
      importElement.scrollIntoView({ block: 'start' })
    }
  }

  // Ohne Repertoire ist die Bibliothek gleich offen, damit man eins anlegen kann
  let bibliothekOffen = $state(false)

  const rep = $derived(bibliothek.aktiv)
  const farbe = $derived<Farbe>(rep?.farbe ?? 'white')
  const ordnerName = $derived(bibliothek.mappen.find((m) => m.id === rep?.mappeId)?.name)

  // ----- Kapitel -----
  let kapitelId = $state<string | null>(null)
  const kapitel = $derived<Kapitel | null>(rep?.kapitel.find((k) => k.id === kapitelId) ?? null)
  /** Karten im Kapitel, samt Unterkapiteln */
  const imKapitel = (k: Kapitel) => bibliothek.aktivKarten.filter((karte) => beginntMit([...karte.linie, karte.san], k.linie))
  const karten = $derived(kapitel ? imKapitel(kapitel) : bibliothek.aktivKarten)

  // Beim Wechsel des Repertoires gilt wieder "Alle Kapitel". Eine Änderung am selben
  // Repertoire, auch aus einem anderen Tab, lässt die Wahl stehen.
  const repId = $derived(rep?.id)
  $effect(() => {
    void repId
    untrack(() => (kapitelId = null))
  })

  /**
   * Nach der Wahl in der Bibliothek: Gehört die Linie auf dem Brett zum neuen Repertoire,
   * bleibt sie stehen. Sonst geht es zur Grundstellung, damit kein falscher Konflikt erscheint.
   */
  function nachWahl() {
    bibliothekOffen = false
    const neu = bibliothek.aktiv
    if (!neu) return
    const passt = vomStart && findeKnoten(baueBaum(bibliothek.kartenVon(neu), neu.farbe), verlauf)
    brett?.setzeLinie(passt ? verlauf : [], neu.farbe)
  }

  let namen = $state<Namensliste | null>(null)
  $effect(() => {
    if (!namen && bibliothek.aktivKarten.length) void ladeNamensliste().then((n) => (namen = n))
  })
  // Der Editor ist auch eingehängt, wenn ein anderer Reiter offen ist. Ohne das Vorrechnen
  // in Stücken würde er bei vielen Karten den Start der Seite blockieren.
  const zugbaum = $derived(baueBaum(bibliothek.aktivKarten, farbe))
  let vorgerechnet = $state.raw<typeof zugbaum | null>(null)
  $effect(() => {
    const neu = zugbaum
    let gilt = true
    void stellungenVorrechnen(neu, () => gilt).then((fertig) => {
      if (fertig) vorgerechnet = neu
    })
    return () => (gilt = false)
  })
  // Nur zum aktuellen Baum, sonst kämen nach einem Wechsel Kapitel des vorigen Repertoires
  const vorschlaege = $derived(
    namen && rep && vorgerechnet === zugbaum ? kapitelVorschlaege(baueNamensbaum(zugbaum, namen), rep.kapitel) : [],
  )
  let vorschlaegeOffen = $state(false)
  let kapitelForm = $state<'neu' | 'umbenennen' | null>(null)
  let kapitelName = $state('')

  /** Lichess-Name der Stellung auf dem Brett, als Vorschlag für ein neues Kapitel */
  function nameHier(): string {
    if (!namen) return ''
    const brettHier = new Chess()
    let name = ''
    for (const san of verlauf) {
      brettHier.move(san)
      name = namen[kurzeFen(brettHier.fen())] ?? name
    }
    return name
  }

  function kapitelWaehlen(k: Kapitel | null) {
    kapitelId = k?.id ?? null
    kapitelForm = null
    if (k) brett?.setzeLinie(k.linie, farbe)
  }

  async function kapitelSpeichern(e: SubmitEvent) {
    e.preventDefault()
    if (!rep) return
    if (kapitelForm === 'neu') {
      const k = await bibliothek.kapitelAnlegen(rep.id, kapitelName, verlauf)
      kapitelId = k.id
    } else if (kapitelForm === 'umbenennen' && kapitel) {
      await bibliothek.kapitelUmbenennen(rep.id, kapitel.id, kapitelName)
    }
    kapitelForm = null
  }

  async function kapitelLoeschen() {
    if (!rep || !kapitel) return
    if (!confirm(t(`Kapitel „${kapitel.name}“ auflösen? Die Karten bleiben im Repertoire, nur die Einteilung fällt weg.`, `Dissolve chapter “${kapitel.name}”? The cards stay in the repertoire, only the grouping goes away.`))) return
    await bibliothek.kapitelLoeschen(rep.id, kapitel.id)
    kapitelId = null
  }

  /** Löscht das Kapitel, seine Unterkapitel und alle Züge darin */
  async function kapitelMitKartenLoeschen() {
    if (!rep || !kapitel) return
    const ids = imKapitel(kapitel).map((k) => k.id)
    const unter = rep.kapitel.filter((k) => k.id !== kapitel.id && beginntMit(k.linie, kapitel.linie))
    const weg = bibliothek.nurHier(rep.id, ids).length
    const bleiben = ids.length - weg
    const teile = [
      t(`Kapitel „${kapitel.name}“ mit allen Zügen löschen?`, `Delete chapter “${kapitel.name}” with all its moves?`),
      unter.length
        ? t(
            `Auch ${unter.length === 1 ? 'das Unterkapitel' : `die ${unter.length} Unterkapitel`} ${unter.map((k) => `„${k.name}“`).join(', ')} ${unter.length === 1 ? 'fällt' : 'fallen'} weg.`,
            `The ${unter.length === 1 ? 'subchapter' : `${unter.length} subchapters`} ${unter.map((k) => `“${k.name}”`).join(', ')} ${unter.length === 1 ? 'goes' : 'go'} too.`,
          )
        : '',
      weg ? t(`${weg} ${weg === 1 ? 'Karte verschwindet' : 'Karten verschwinden'} samt Lernstand.`, `${weg} ${weg === 1 ? 'card disappears' : 'cards disappear'} with their progress.`) : '',
      bleiben ? t(`${bleiben} ${bleiben === 1 ? 'Karte bleibt' : 'Karten bleiben'} in einem anderen Repertoire erhalten.`, `${bleiben} ${bleiben === 1 ? 'card stays' : 'cards stay'} in another repertoire.`) : '',
    ]
    if (!confirm(teile.filter(Boolean).join('\n\n'))) return
    const { id } = kapitel
    const von = rep.id
    for (const k of unter) await bibliothek.kapitelLoeschen(von, k.id)
    await bibliothek.kapitelMitKartenLoeschen(von, id, ids)
    kapitelId = null
  }

  async function vorschlaegeAnlegen() {
    if (!rep) return
    await bibliothek.kapitelAnlegenMehrere(rep.id, vorschlaege)
    vorschlaegeOffen = false
  }

  // ----- Baum und Abgleich mit dem Brett -----
  const baum = $derived(baueBaum(karten, farbe))
  /** Ein Repertoire hat je Stellung einen eigenen Zug, andere Repertoires dürfen anders spielen */
  const pruefung = $derived.by(() => {
    if (!vomStart) return null
    const p = pruefeLinie(verlauf, farbe, bibliothek.aktivKarten)
    // Als neu zählt nur, was es auch in keinem anderen Repertoire gibt
    return { ...p, neueZuege: Math.max(0, p.neueZuege - ausAnderen) }
  })
  /** Eigene Züge der Linie, die es als Karte schon gibt, aber nicht in diesem Repertoire */
  const ausAnderen = $derived.by(() => {
    if (!vomStart || !rep) return 0
    const belegt = new Set(bibliothek.aktivKarten.map((k) => k.stellung))
    const vorhanden = new Set(kartei.karten.map((k) => k.id))
    return kartenAusLinie(verlauf, farbe).filter((k) => vorhanden.has(k.id) && !belegt.has(k.stellung)).length
  })
  const aktuell = $derived(vomStart ? findeKnoten(baum, verlauf) : undefined)
  const amZug = $derived<Farbe>(verlauf.length % 2 === 0 ? 'white' : 'black')
  const aktivSchluessel = $derived(vomStart ? verlauf.join(' ') : '')

  let netzGross = $state(false)
  let menueOffen = $state(false)

  // ----- Eröffnungsfamilien: jede hat im Netz ihre Farbe und lässt sich einzeln zeigen -----
  let familie = $state<number | null>(null)
  const familien = $derived(familienIm(baum))
  const netzBaum = $derived(familie !== null && familien.some((f) => f.familie === familie) ? nurFamilie(baum, familie) : baum)

  // Führt das Brett in eine andere Familie, zeigt das Netz wieder alle
  $effect(() => {
    void aktivSchluessel
    // Nur ein Zug auf dem Brett zählt, nicht die Wahl der Familie selbst
    untrack(() => {
      if (aktuell?.pfad.length && familie !== null && !findeKnoten(netzBaum, aktuell.pfad)) familie = null
    })
  })

  const kartenHier = $derived(vomStart && verlauf.length ? kartenImZweig(bibliothek.aktivKarten, farbe, verlauf) : [])

  // Der aktuelle Zug im Baum bleibt im sichtbaren Bereich, auch beim Blättern mit den Pfeiltasten
  $effect(() => {
    void aktivSchluessel
    baumElement?.querySelector('.zug.aktiv')?.scrollIntoView({ block: 'nearest' })
  })

  // Meldungen gelten nur für die Linie, bei der sie entstanden sind
  $effect(() => {
    void verlauf
    meldung = null
  })

  function waehlen(pfad: string[]) {
    brett?.setzeLinie(pfad, farbe)
  }

  /** Repertoire für die Übernahme: das aktive, sonst ein neues der Farbe am Brett */
  async function zielRep() {
    return rep ?? (await bibliothek.standard(farbe))
  }

  async function uebernehmen() {
    const ziel = await zielRep()
    const { neu, vorhanden } = await bibliothek.linienAufnehmen(ziel.id, kartenAusLinie(verlauf, farbe))
    meldung = t(
      `${neu} ${neu === 1 ? 'Zug' : 'Züge'} neu in „${ziel.name}“.` +
        (vorhanden ? ` ${vorhanden} ${vorhanden === 1 ? 'kannte' : 'kannten'} du schon, der Lernstand bleibt.` : ''),
      `${neu} new ${neu === 1 ? 'move' : 'moves'} in “${nameAnzeige(ziel.name)}”.` +
        (vorhanden ? ` You already knew ${vorhanden}, their progress stays.` : ''),
    )
  }

  async function ersetzen(k: Konflikt) {
    const ziel = await zielRep()
    const ids = kartenAbZug(bibliothek.kartenVon(ziel), farbe, k.stellung, k.alt).map((karte) => karte.id)
    const weg = bibliothek.nurHier(ziel.id, ids).length
    const frage = t(
      `Statt ${k.alt} spielst du in „${ziel.name}“ künftig ${k.neu}. ` +
        `Der alte Zweig mit ${ids.length} Karte${ids.length === 1 ? '' : 'n'} verlässt dieses Repertoire.` +
        (weg ? ` ${weg} davon ${weg === 1 ? 'steht' : 'stehen'} in keinem anderen Repertoire und ${weg === 1 ? 'wird' : 'werden'} samt Lernstand gelöscht.` : ' In deinen anderen Repertoires bleibt er erhalten.') +
        ' Fortfahren?',
      `Instead of ${k.alt} you will play ${k.neu} in “${nameAnzeige(ziel.name)}”. ` +
        `The old branch with ${ids.length} card${ids.length === 1 ? '' : 's'} leaves this repertoire.` +
        (weg ? ` ${weg} of them ${weg === 1 ? 'is' : 'are'} in no other repertoire and will be deleted with their progress.` : ' It stays in your other repertoires.') +
        ' Continue?',
    )
    if (!confirm(frage)) return
    await bibliothek.herausnehmen(ziel.id, ids)
    const { neu } = await bibliothek.linienAufnehmen(ziel.id, kartenAusLinie(verlauf, farbe))
    meldung = t(`${k.neu} steht jetzt im Repertoire. ${neu} neue Karte${neu === 1 ? '' : 'n'}.`, `${k.neu} is now in the repertoire. ${neu} new card${neu === 1 ? '' : 's'}.`)
  }

  async function zweigLoeschen() {
    if (!rep) return
    const ids = kartenHier.map((k) => k.id)
    const weg = bibliothek.nurHier(rep.id, ids).length
    const frage = t(
      `Den Zweig ab ${zugMitNummer(verlauf)} mit ${ids.length} Karte${ids.length === 1 ? '' : 'n'} aus „${rep.name}“ entfernen?` +
        (weg ? ` ${weg} davon ${weg === 1 ? 'steht' : 'stehen'} in keinem anderen Repertoire und ${weg === 1 ? 'wird' : 'werden'} samt Lernstand gelöscht.` : ' Die Karten bleiben in deinen anderen Repertoires erhalten.'),
      `Remove the branch from ${zugMitNummer(verlauf)} with ${ids.length} card${ids.length === 1 ? '' : 's'} from “${nameAnzeige(rep.name)}”?` +
        (weg ? ` ${weg} of them ${weg === 1 ? 'is' : 'are'} in no other repertoire and will be deleted with their progress.` : ' The cards stay in your other repertoires.'),
    )
    if (!ids.length || !confirm(frage)) return
    await bibliothek.herausnehmen(rep.id, ids)
    brett?.setzeLinie(verlauf.slice(0, -1), farbe)
  }

  let exportMeldung = $state<string | null>(null)
  let studieOffen = $state(false)
  /** Lädt das Repertoire als PGN-Datei herunter, ein Kapitel pro Eröffnung */
  async function pgnExport() {
    const kapitelListe = await repertoireExportieren(ausRepertoireBaum(baum), { titel: titel(), farbe })
    exportMeldung = kapitelMeldung(kapitelListe)
  }
  const titel = () => (kapitel ? `${rep?.name}: ${kapitel.name}` : (rep?.name ?? t('Mein Repertoire', 'My repertoire')))
</script>

<svelte:window
  onclick={(e) => {
    // Jede Wahl und jeder Klick daneben schließt das Menü, nur der Klick auf seinen Kopf nicht
    if (menueOffen && !(e.target as Element).closest?.('.menue summary')) menueOffen = false
  }}
/>

{#snippet hereinholen()}
  <button type="button" class="importknopf" onclick={() => (diebOffen = true)} title={t('Repertoire einer anderen Person aus ihren Lichess-Partien übernehmen', 'Take over another person’s repertoire from their Lichess games')}>{t('Von Spieler übernehmen', 'Copy from a player')}</button>
  <button type="button" class="importknopf" onclick={importZeigen}>↥ {t('Importieren', 'Import')}</button>
{/snippet}

{#snippet familienwahl()}
  {#if familien.length > 1}
    <div class="familien" role="group" aria-label={t('Eröffnungen', 'Openings')}>
      {#each familien as f (f.familie)}
        <button type="button" style="--linie: {familienFarbe(f.familie)}" aria-pressed={familie === f.familie} onclick={() => (familie = familie === f.familie ? null : f.familie)}>
          <strong>{familienName(f.familie)}</strong>
          <span>{mehrzahl(f.linien, 'Linie', 'Linien', 'line', 'lines')}</span>
        </button>
      {/each}
    </div>
  {/if}
{/snippet}

<section>
  <!-- Import und Übernehmen von Spielern bekommen den ganzen Reiter. Kapitel, Kennzahlen und Baum stören dabei nur. -->
  {#if importOffen}
    <div bind:this={importElement}><RepertoireImport schliessen={() => (importOffen = false)} nachOben={importZeigen} /></div>
  {:else if diebOffen}
    <RepertoireDieb {brett} {verlauf} schliessen={() => (diebOffen = false)} fertig={() => {}} />
  {:else}
  <!-- Welches Repertoire gerade offen ist, ein Klick öffnet die Bibliothek -->
  <button type="button" class="repwahl" aria-expanded={bibliothekOffen} onclick={() => (bibliothekOffen = !bibliothekOffen)}>
    <span class="stein" class:schwarz={farbe === 'black'}></span>
    <span class="repname">
      {#if ordnerName}<span class="pfad">{nameAnzeige(ordnerName)} /</span>{/if}
      <strong>{rep ? nameAnzeige(rep.name) : t('Kein Repertoire', 'No repertoire')}</strong>
    </span>
    <span class="anzahl">{mehrzahl(bibliothek.aktivKarten.length, 'Karte', 'Karten', 'card', 'cards')}</span>
    <span class="pfeil" aria-hidden="true">{bibliothekOffen ? '▴' : '▾'}</span>
  </button>
  {#if bibliothekOffen || (bibliothek.geladen && !bibliothek.repertoires.length)}
    <Bibliothek gewaehlt={nachWahl} />
  {/if}

  {#if rep}
    <!-- Kapitel teilen ein großes Repertoire auf, etwa "gegen Sizilianisch" -->
    <div class="kapitelleiste" role="group" aria-label={t('Kapitel', 'Chapters')}>
      {#if rep.kapitel.length > KNOEPFE_BIS}
        <!-- Viele Kapitel als Knöpfe würden den halben Reiter füllen, eine Auswahlliste bleibt eine Zeile -->
        <select
          class="kapitelauswahl"
          aria-label={t('Kapitel wählen', 'Choose chapter')}
          value={kapitel?.id ?? ''}
          onchange={(e) => kapitelWaehlen(rep.kapitel.find((k) => k.id === e.currentTarget.value) ?? null)}
        >
          <option value="">{t(`Alle ${rep.kapitel.length} Kapitel`, `All ${rep.kapitel.length} chapters`)} ({bibliothek.aktivKarten.length})</option>
          {#each rep.kapitel as k (k.id)}<option value={k.id}>{k.name} ({imKapitel(k).length})</option>{/each}
        </select>
      {:else}
      <button type="button" class="kapitel" class:aktiv={!kapitel} onclick={() => kapitelWaehlen(null)}>
        {t('Alle', 'All')} <span class="anzahl">{bibliothek.aktivKarten.length}</span>
      </button>
      {#each rep.kapitel as k (k.id)}
        <button type="button" class="kapitel" class:aktiv={kapitel?.id === k.id} title="{t('ab', 'from')} {linieText(k.linie)}" onclick={() => kapitelWaehlen(k)}>
          {k.name} <span class="anzahl">{imKapitel(k).length}</span>
        </button>
      {/each}
      {/if}
      <button
        type="button"
        class="kapitel neu"
        disabled={!vomStart || !verlauf.length}
        title={vomStart && verlauf.length ? t(`Neues Kapitel ab ${linieText(verlauf)}`, `New chapter from ${linieText(verlauf)}`) : t('Spiele zuerst die Züge bis zum Beginn des Kapitels', 'First play the moves up to the start of the chapter')}
        onclick={() => {
          kapitelForm = kapitelForm === 'neu' ? null : 'neu'
          kapitelName = nameHier()
        }}>+ {t('Kapitel ab hier', 'Chapter from here')}</button
      >
      {#if vorschlaege.length}
        <button type="button" class="kapitel neu" aria-expanded={vorschlaegeOffen} onclick={() => (vorschlaegeOffen = !vorschlaegeOffen)}>
          {t('Vorschläge', 'Suggestions')} ({vorschlaege.length})
        </button>
      {/if}
    </div>

    {#if kapitelForm}
      <form class="kapitelform" onsubmit={kapitelSpeichern}>
        <label>
          <span>{kapitelForm === 'neu' ? t(`Neues Kapitel ab ${linieText(verlauf)}`, `New chapter from ${linieText(verlauf)}`) : t('Neuer Name', 'New name')}</span>
          <!-- svelte-ignore a11y_autofocus -->
          <input type="text" bind:value={kapitelName} maxlength="80" autofocus placeholder={t('etwa gegen Sizilianisch', 'e.g. against the Sicilian')} />
        </label>
        <button type="submit" class="primaer">{kapitelForm === 'neu' ? t('Anlegen', 'Create') : t('Speichern', 'Save')}</button>
        <button type="button" onclick={() => (kapitelForm = null)}>{t('Abbrechen', 'Cancel')}</button>
      </form>
    {:else if vorschlaegeOffen && vorschlaege.length}
      <div class="kapitelform vorschlaege">
        <p>{t('Nach den Lichess-Namen deiner Linien passen diese Kapitel:', 'Based on the Lichess names of your lines, these chapters fit:')}</p>
        <ul>
          {#each vorschlaege as v (v.linie.join(' '))}<li><strong>{v.name}</strong> {t('ab', 'from')} {linieText(v.linie)}</li>{/each}
        </ul>
        <button type="button" class="primaer" onclick={vorschlaegeAnlegen}>{t('Alle anlegen', 'Create all')}</button>
        <button type="button" onclick={() => (vorschlaegeOffen = false)}>{t('Abbrechen', 'Cancel')}</button>
      </div>
    {:else if kapitel}
      <p class="kapitelinfo">
        {t('Kapitel ab', 'Chapter from')} {linieText(kapitel.linie)}.
        <button type="button" class="link" onclick={() => ((kapitelForm = 'umbenennen'), (kapitelName = kapitel.name))}>{t('Umbenennen', 'Rename')}</button>
        <button type="button" class="link" onclick={kapitelLoeschen} title={t('Das Kapitel verschwindet, seine Züge bleiben im Repertoire', 'The chapter goes away, its moves stay in the repertoire')}>{t('Auflösen', 'Dissolve')}</button>
        <button type="button" class="link gefahr" onclick={kapitelMitKartenLoeschen} title={t('Das Kapitel und alle seine Züge verschwinden', 'The chapter and all its moves go away')}>{t('Mit Zügen löschen', 'Delete with moves')}</button>
      </p>
    {/if}
  {/if}

  <div class="leiste">
    <p class="kennzahlen">
      {#if baum.kinder.length}
        {mehrzahl(baum.karten, 'Karte', 'Karten', 'card', 'cards')} · {mehrzahl(anzahlLinien(baum), 'Linie', 'Linien', 'line', 'lines')} · {t('bis Zug', 'to move')} {tiefe(baum)}
      {/if}
    </p>
      {#if baum.kinder.length}
        <!-- Mit Linien zählt das Netz, da reicht ein Menü. Ohne Linien stehen die Knöpfe offen da, siehe unten. -->
        <details class="menue" bind:open={menueOffen}>
          <summary>{t('Import und Export', 'Import and export')} <span aria-hidden="true">▾</span></summary>
          <div class="eintraege">
            {@render hereinholen()}
            <button type="button" class="importknopf" onclick={pgnExport} title={t('Für eine Lichess-Studie oder ChessBase: ein Kapitel pro Eröffnung', 'For a Lichess study or ChessBase: one chapter per opening')}>↓ {t('Als PGN-Datei', 'As PGN file')}</button>
            <button type="button" class="importknopf" onclick={() => (studieOffen = !studieOffen)} aria-expanded={studieOffen} title={t('Direkt als Lichess-Studie anlegen, ein Kapitel pro Eröffnung', 'Create directly as a Lichess study, one chapter per opening')}>→ {t('Als Lichess-Studie', 'As Lichess study')}</button>
          </div>
        </details>
      {:else}
        <span class="knopfreihe">{@render hereinholen()}</span>
      {/if}
  </div>

  {#if exportMeldung}<p class="exportmeldung">{exportMeldung}</p>{/if}
  {#if studieOffen}
    <LichessStudie wurzel={() => ausRepertoireBaum(baum)} titel={titel()} {farbe} schliessen={() => (studieOffen = false)} />
  {/if}

  <!-- Abgleich der Brett-Linie mit dem Repertoire. Ganz ohne Repertoire und Züge reicht der Text darunter. -->
  {#if rep || verlauf.length || meldung}
  <div class="status">
    {#if !vomStart}
      <p>{t('Diese Stellung stammt nicht aus einer Linie ab der Grundstellung. Klick auf einen Zug im Baum oder auf „Grundstellung“.', 'This position does not come from a line starting at the initial position. Click a move in the tree or “Start position”.')}</p>
    {:else if pruefung?.konflikt}
      {@const k = pruefung.konflikt}
      <p class="warnung">
        {#if sprache.aktuell === 'en'}
          On your move {Math.floor(k.index / 2) + 1} your repertoire has <strong>{k.alt}</strong>. You played <strong>{k.neu}</strong>.
        {:else}
          Bei deinem {Math.floor(k.index / 2) + 1}. Zug steht in deinem Repertoire
          <strong>{k.alt}</strong>. Du hast <strong>{k.neu}</strong> gespielt.
        {/if}
      </p>
      <div class="knoepfe">
        <button type="button" class="primaer" onclick={() => ersetzen(k)}>{t(`${k.neu} übernehmen`, `Use ${k.neu}`)}</button>
        <button type="button" onclick={() => waehlen([...verlauf.slice(0, k.index), k.alt])}>{t('Zurück zu', 'Back to')} {k.alt}</button>
      </div>
    {:else if pruefung && (pruefung.neueZuege > 0 || ausAnderen > 0)}
      <p>
        {#if pruefung.neueZuege}
          {t('Diese Linie enthält', 'This line has')} <strong>{pruefung.neueZuege}</strong>
          {pruefung.neueZuege === 1 ? t('neuen Zug', 'new move') : t('neue Züge', 'new moves')} {t('für', 'for')} {farbeText(farbe)}.
        {/if}
        {#if ausAnderen}
          {t(
            `${ausAnderen === 1 ? 'Einen Zug' : `${ausAnderen} Züge`} davon kennst du schon aus einem anderen Repertoire, der Lernstand bleibt.`,
            `You already know ${ausAnderen === 1 ? 'one move' : `${ausAnderen} moves`} of it from another repertoire, the progress stays.`,
          )}
        {/if}
      </p>
      <div class="knoepfe">
        <button type="button" class="primaer" onclick={uebernehmen}>{t('Ins Repertoire übernehmen', 'Add to repertoire')}</button>
      </div>
    {:else if verlauf.length === 0}
      <p>{t('Grundstellung. Klick auf einen Zug im Baum oder spiele auf dem Brett, um eine Linie anzulegen.', 'Starting position. Click a move in the tree or play on the board to create a line.')}</p>
    {:else if aktuell}
      {@const antwort = aktuell.kinder.find((k) => k.eigener)}
      <p>
        {#if amZug === farbe && antwort}
          {t(`Nach ${zugMitNummer(verlauf)} spielst du ${zugMitNummer(antwort.pfad)}.`, `After ${zugMitNummer(verlauf)} you play ${zugMitNummer(antwort.pfad)}.`)}
        {:else}
          {t(
            `${zugMitNummer(verlauf)} ist in deinem Repertoire. Spiele mögliche Antworten des Gegners, um weitere Linien anzulegen. Der Explorer zeigt, welche häufig sind.`,
            `${zugMitNummer(verlauf)} is in your repertoire. Play possible replies of the opponent to add more lines. The Explorer shows which are common.`,
          )}
        {/if}
      </p>
      {#if kartenHier.length}
        <div class="knoepfe">
          <button type="button" class="gefahr" onclick={zweigLoeschen}>
            {t('Zweig löschen', 'Delete branch')} ({mehrzahl(kartenHier.length, 'Karte', 'Karten', 'card', 'cards')})
          </button>
        </div>
      {/if}
    {:else}
      <p>{t(`Der Gegner hat ${zugMitNummer(verlauf)} gespielt. Spiele deine Antwort, damit die Linie ins Repertoire kommt.`, `Your opponent played ${zugMitNummer(verlauf)}. Play your answer to add the line to the repertoire.`)}</p>
    {/if}
    {#if meldung}<p class="meldung">{meldung}</p>{/if}
  </div>
  {/if}

  {#if baum.kinder.length}
    <div class="netzkopf">
    <div class="ansichtswahl" role="group" aria-label={t('Ansicht des Repertoires', 'Repertoire view')}>
      <button type="button" aria-pressed={baumansicht.aktuell === 'netz'} onclick={() => baumansicht.setzen('netz')}>{t('Netz', 'Map')}</button>
      <button type="button" aria-pressed={baumansicht.aktuell === 'liste'} onclick={() => baumansicht.setzen('liste')}>{t('Liste', 'List')}</button>
    </div>
    {#if baumansicht.aktuell === 'netz'}<button type="button" class="importknopf" onclick={() => (netzGross = true)}>⤢ {t('Groß anzeigen', 'Show large')}</button>{/if}
    </div>
    {#if netzGross}
      <NetzFenster titel={rep ? nameAnzeige(rep.name) : t('Liniennetz', 'Line map')} schliessen={() => (netzGross = false)}>
        {@render familienwahl()}
        <Liniennetz
          wurzel={netzBaum}
          aktiv={aktivSchluessel}
          jetzt={kartei.jetzt}
          waehlen={(pfad) => {
            netzGross = false
            waehlen(pfad)
          }}
        />
        <p class="legende">{t('Ein Klick auf einen Halt schließt das Fenster und stellt die Stellung aufs Brett.', 'Click a stop to close this window and put the position on the board.')}</p>
      </NetzFenster>
    {/if}
    {#if baumansicht.aktuell === 'netz'}
    {@render familienwahl()}
    <Liniennetz wurzel={netzBaum} aktiv={aktivSchluessel} jetzt={kartei.jetzt} {waehlen} />
    <p class="legende">
      {t(
        'Große Halte sind deine Züge, kleine die des Gegners. Gefüllt heißt fällig. Ein Klick stellt die Stellung aufs Brett, „+“ zeigt weitere Linien.',
        'Large stops are your moves, small ones your opponent’s. Filled means due. Click a stop to put it on the board, “+” shows more lines.',
      )}
    </p>
    {:else}
    <div class="baum" bind:this={baumElement}>
      {#each baum.kinder as kind (kind.san)}
        <BaumZweig knoten={kind} aktiv={aktivSchluessel} jetzt={kartei.jetzt} {waehlen} />
      {/each}
    </div>
    <p class="legende">
      {#if sprache.aktuell === 'en'}<strong>Bold</strong> are your moves, grey your opponent’s. A blue dot means the card is due.{:else}<strong>Fett</strong> sind deine Züge, grau die des Gegners. Ein blauer Punkt heißt: Die Karte ist fällig.{/if}
    </p>
    {/if}
  {:else}
    <div class="leer">
      <p>
        {kapitel
          ? t(`Das Kapitel „${kapitel.name}“ ist noch leer.`, `The chapter “${kapitel.name}” is still empty.`)
          : rep
            ? t(`„${rep.name}“ ist noch leer.`, `“${nameAnzeige(rep.name)}” is still empty.`)
            : t('Noch kein Repertoire.', 'No repertoire yet.')}
      </p>
      <p>{t('Spiele auf dem Brett eine Linie ab der Grundstellung und übernimm sie hier. Jeder deiner Züge wird eine Lernkarte, die Züge des Gegners bilden die Verzweigungen.', 'Play a line from the starting position on the board and add it here. Each of your moves becomes a card, the opponent’s moves form the branches.')}</p>
      <p>{t('Oder importiere eine Lichess-Studie oder eine PGN-Datei mit allen Varianten über „Importieren“.', 'Or import a Lichess study or a PGN file with all variations via “Import”.')}</p>
    </div>
  {/if}
  {/if}
</section>

<style>
  .repwahl {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.5rem 0.75rem;
    margin-bottom: 0.6rem;
    border: 1px solid var(--rand);
    border-radius: 10px;
    background: var(--grund);
    color: var(--text);
    text-align: left;
  }
  .repwahl:hover {
    background: var(--flaeche-hoch);
  }
  .repname {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .pfad {
    color: var(--text-leise);
    margin-right: 0.25rem;
  }
  .pfeil {
    color: var(--text-leise);
  }
  .kapitelleiste {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    margin-bottom: 0.6rem;
  }
  .kapitelauswahl {
    flex: 1 1 100%;
    min-width: 0;
    text-overflow: ellipsis;
  }
  .kapitel {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.25rem 0.65rem;
    border-radius: 999px;
    font-size: var(--schrift-neben);
  }
  .kapitel.aktiv {
    border-color: var(--akzent);
    background: var(--akzent-dunkel);
    color: var(--text);
  }
  .kapitel.aktiv .anzahl {
    color: inherit;
  }
  .kapitel.neu {
    border-style: dashed;
    color: var(--text-leise);
  }
  .kapitelform {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 0.5rem;
    padding: 0.6rem;
    margin-bottom: 0.6rem;
    border-radius: 8px;
    background: var(--flaeche-hoch);
    font-size: var(--schrift-neben);
  }
  .kapitelform label {
    flex: 1 1 14rem;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    color: var(--text-leise);
    font-size: var(--schrift-klein);
  }
  .kapitelform input {
    font: inherit;
    font-size: var(--schrift-text);
    color: var(--text);
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 6px;
    padding: 0.35rem 0.5rem;
  }
  .kapitelform button {
    padding: 0.35rem 0.7rem;
    font-size: var(--schrift-neben);
  }
  .vorschlaege p,
  .vorschlaege ul {
    width: 100%;
    margin: 0;
  }
  .vorschlaege ul {
    padding-left: 1.1rem;
    color: var(--text-leise);
  }
  .kapitelinfo {
    margin: -0.2rem 0 0.6rem;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .link.gefahr {
    color: var(--schlecht);
  }
  .link {
    border: none;
    background: none;
    padding: 0 0.25rem;
    color: var(--akzent);
    font-size: inherit;
    cursor: pointer;
  }
  .stein {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #e7e9ef;
    border: 1px solid #59617a;
  }
  .stein.schwarz {
    background: #0a0c10;
  }
  .anzahl {
    font-size: var(--schrift-klein);
    color: var(--text-sehr-leise);
  }
  .leiste {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-top: 0.7rem;
  }
  .kennzahlen {
    margin: 0;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .knopfreihe {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .menue {
    position: relative;
    /* Auch in einer eigenen Zeile rechts, sonst ragt die Liste am Handy links hinaus */
    margin-left: auto;
  }
  .menue summary {
    padding: 0.25rem 0.65rem;
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    background: var(--flaeche-hoch);
    font-size: var(--schrift-neben);
    cursor: pointer;
    list-style: none;
  }
  .menue summary::-webkit-details-marker {
    display: none;
  }
  .menue summary:hover {
    background: var(--flaeche-hover);
  }
  .eintraege {
    position: absolute;
    right: 0;
    z-index: 5;
    display: grid;
    gap: 0.25rem;
    margin-top: 0.3rem;
    padding: 0.4rem;
    background: var(--flaeche);
    border: 1px solid var(--rand-hell);
    border-radius: var(--radius-klein);
    box-shadow: var(--schatten);
  }
  .eintraege .importknopf {
    padding: 0.45rem 0.7rem;
    text-align: left;
  }
  .importknopf {
    padding: 0.25rem 0.65rem;
    font-size: var(--schrift-neben);
    white-space: nowrap;
  }
  .status {
    margin: 0.9rem 0;
    padding: 0.8rem 0.9rem;
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    font-size: var(--schrift-text);
  }
  .status p {
    margin: 0;
  }
  .warnung {
    color: var(--warnung);
  }
  .knoepfe {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.7rem;
  }
  .knoepfe button {
    padding: 0.35rem 0.75rem;
    font-size: var(--schrift-text);
  }
  .gefahr {
    color: var(--schlecht);
  }
  .gefahr:hover:not(:disabled) {
    background: var(--schlecht-flaeche);
    border-color: color-mix(in srgb, var(--schlecht) 40%, transparent);
  }
  .meldung {
    margin-top: 0.6rem !important;
    color: var(--gut);
  }
  .netzkopf {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.8rem;
  }
  .ansichtswahl {
    display: inline-flex;
    border: 1px solid var(--rand);
    border-radius: 999px;
    overflow: hidden;
  }
  .ansichtswahl button {
    border: none;
    border-radius: 0;
    padding: 0.3rem 1rem;
    font-size: var(--schrift-neben);
    background: transparent;
    color: var(--text-leise);
  }
  .ansichtswahl button[aria-pressed='true'] {
    background: var(--akzent-dunkel);
    color: var(--text);
    font-weight: 600;
  }
  .familien {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
    gap: 0.6rem;
    margin-bottom: 0.9rem;
  }
  .familien button {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    padding: 0.35rem 0.5rem;
    border: none;
    border-top: 5px solid var(--linie);
    border-radius: 0;
    background: none;
    text-align: left;
    font-size: var(--schrift-neben);
    line-height: 1.35;
  }
  .familien button:hover,
  .familien button[aria-pressed='true'] {
    background: var(--flaeche-hoch);
  }
  .familien button[aria-pressed='true'] {
    border-top-width: 9px;
    padding-top: calc(0.35rem - 4px);
  }
  .familien span {
    color: var(--text-leise);
  }
  .baum {
    padding: 0.3rem 0.2rem;
  }
  .legende {
    margin-top: 0.8rem;
    font-size: var(--schrift-neben);
    color: var(--text-sehr-leise);
  }
  .leer {
    color: var(--text-leise);
    font-size: var(--schrift-text);
  }
  .exportmeldung {
    margin: 0 0 0.6rem;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
</style>

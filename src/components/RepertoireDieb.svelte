<!--
  Repertoire klauen: Lichess-Namen eingeben, die Partien dieses Spielers laden und
  daraus sein Repertoire für eine Farbe ableiten. Pro Stellung wird der häufigste,
  der erfolgreichste oder der neueste Zug genommen. Vor dem Übernehmen zeigt eine
  Vorschau die Linien und was davon neu ist.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { farbeText, mehrzahl, nameAnzeige, sprache, t } from '../sprache/sprache.svelte'
  import { anmeldung } from '../lichess/anmeldung.svelte'
  import { LichessFehler, partienStreamen } from '../lichess/api'
  import {
    baueSpielerBaum,
    beuteAlsPgn,
    kinderNachHaeufigkeit,
    klaue,
    type DiebModus,
    type GeklauterZug,
    type SpielerBaum,
  } from '../analyse/dieb'
  import { zugMitNummer } from '../repertoire/baum'
  import { kartenAusPartie } from '../repertoire/pgn'
  import type { Farbe } from '../repertoire/typen'
  import { vergleicheMitKartei } from '../repertoire/vorschau'
  import { diebVorschau } from '../analyse/diebVorschau.svelte'
  import { kapitelMeldung, repertoireExportieren } from '../repertoire/pgnExport'
  import LichessStudie from './LichessStudie.svelte'
  import RepertoireZiel, { zielRepertoire } from './RepertoireZiel.svelte'
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import type Schachbrett from './Schachbrett.svelte'

  interface Props {
    brett: ReturnType<typeof Schachbrett> | null
    /** Züge auf dem Brett, damit der passende Zug in der Vorschau markiert wird */
    verlauf: string[]
    schliessen: () => void
    /** nach dem Übernehmen: Editor auf diese Farbe stellen */
    fertig: (farbe: Farbe) => void
  }

  let { brett, verlauf, schliessen, fertig }: Props = $props()

  const aktiv = $derived(verlauf.join(' '))
  let baumElement = $state<HTMLElement | null>(null)

  // Der Zug auf dem Brett bleibt in der Vorschau sichtbar, auch beim Blättern mit den Pfeiltasten
  $effect(() => {
    void aktiv
    baumElement?.querySelector('.zug.aktiv')?.scrollIntoView({ block: 'nearest' })
  })

  const TEMPI = [
    { id: 'bullet', name: () => 'Bullet' },
    { id: 'blitz', name: () => 'Blitz' },
    { id: 'rapid', name: () => 'Rapid' },
    { id: 'classical', name: () => t('Klassisch', 'Classical') },
  ]
  const MODI: { id: DiebModus; name: () => string; text: (wer: string) => string }[] = [
    { id: 'haeufig', name: () => t('Häufigste', 'Most played'), text: (wer) => t(`was ${wer} hier am öftesten spielt`, `what ${wer} plays most often here`) },
    { id: 'erfolg', name: () => t('Erfolgreichste', 'Most successful'), text: (wer) => t(`womit ${wer} hier die meisten Punkte holt`, `what scores best for ${wer} here`) },
    { id: 'neu', name: () => t('Neueste', 'Most recent'), text: (wer) => t(`was ${wer} hier zuletzt gespielt hat`, `what ${wer} played here most recently`) },
  ]

  // Eingaben für den Download
  let name = $state('')
  let farbe = $state<Farbe>('black')
  let anzahl = $state(300)
  let tempo = $state<string[]>(['blitz', 'rapid', 'classical'])

  // Download
  let laedt = $state(false)
  let geladen = $state(0)
  let abbruch: AbortController | null = null
  let fehler = $state<string | null>(null)
  let ergebnis = $state<string | null>(null)

  // Ergebnis des Downloads und Auswahl daraus
  let baum = $state.raw<SpielerBaum | null>(null)
  let spieler = $state('')
  let start = $state('')
  let modus = $state<DiebModus>('haeufig')
  let bisZug = $state(8)
  let minPartien = $state(3)

  const nameGueltig = $derived(/^[A-Za-z0-9_-]{2,30}$/.test(name.trim()))

  async function laden() {
    fehler = null
    ergebnis = null
    laedt = true
    geladen = 0
    abbruch = new AbortController()
    const gesucht = name.trim()
    try {
      const liste = await partienStreamen(gesucht, {
        farbe,
        tempo,
        anzahl,
        token: anmeldung.token,
        beiPartie: (n) => (geladen = n),
        abbruch: abbruch.signal,
      })
      const neu = baueSpielerBaum(liste, gesucht, farbe)
      if (!neu.partien) {
        fehler = t(
          `Mit ${farbeText(farbe)} gibt es von ${gesucht} keine passenden Partien. Wähle mehr Zeitkontrollen oder die andere Farbe.`,
          `${gesucht} has no matching games as ${farbeText(farbe)}. Choose more time controls or the other color.`,
        )
        return
      }
      // Den Namen so schreiben, wie Lichess ihn führt
      const p = liste.find((x) => x.players[farbe].user?.id === gesucht.toLowerCase())
      spieler = p?.players[farbe].user?.name ?? gesucht
      baum = neu
      start = farbe === 'black' ? (kinderNachHaeufigkeit(neu.wurzel)[0]?.san ?? '') : ''
      // Mindestzahl an die Menge anpassen, damit seltene Ausreißer nicht mitkommen
      minPartien = Math.max(2, Math.min(10, Math.round(neu.partien / 60)))
    } catch (f) {
      if ((f as Error).name === 'AbortError') return
      fehler = lichessText(f, gesucht)
    } finally {
      laedt = false
      abbruch = null
    }
  }

  function lichessText(f: unknown, wer: string): string {
    if (f instanceof LichessFehler) {
      if (f.status === 404) return t(`Auf Lichess gibt es kein Konto „${wer}“.`, `There is no Lichess account “${wer}”.`)
      if (f.status === 429) return t('Lichess bremst gerade die Anfragen. Versuch es in einer Minute noch einmal.', 'Lichess is slowing down requests right now. Try again in a minute.')
      return t(`Lichess antwortet mit Fehler ${f.status}.`, `Lichess responded with error ${f.status}.`)
    }
    return t('Lichess ist gerade nicht erreichbar. Prüfe deine Internetverbindung.', 'Lichess is unreachable right now. Check your internet connection.')
  }

  function tempoUmschalten(id: string) {
    tempo = tempo.includes(id) ? tempo.filter((t) => t !== id) : [...tempo, id]
  }

  function zurueck() {
    baum = null
    ergebnis = null
    fehler = null
  }

  /** Mögliche Einstiege: als Schwarz gegen einen ersten Zug, als Weiß mit einem ersten Zug */
  const startOptionen = $derived.by(() => {
    if (!baum) return []
    const zuege = kinderNachHaeufigkeit(baum.wurzel).filter((k) => k.n >= 2 || baum!.partien < 20)
    const liste = zuege.map((k) => ({
      wert: k.san,
      text: `${farbe === 'black' ? t('gegen', 'against') : t('mit', 'with')} 1. ${k.san} (${mehrzahl(k.n, 'Partie', 'Partien', 'game', 'games')})`,
    }))
    if (farbe === 'white') liste.unshift({ wert: '', text: t('Eröffnungszug nach Auswahl unten', 'First move by the choice below') })
    else liste.push({ wert: '', text: t('gegen alle ersten Züge', 'against all first moves') })
    return liste
  })

  const beute = $derived(
    baum ? klaue(baum, { start: start ? [start] : [], modus, bisHalbzug: bisZug * 2, minPartien }) : null,
  )
  const beutePgn = $derived(beute ? beuteAlsPgn(beute, spieler) : null)
  const karten = $derived(beutePgn ? kartenAusPartie(beutePgn, farbe, t(`Repertoire von ${spieler}`, `Repertoire of ${spieler}`)) : null)

  // Die Vorschau gilt auch für die Pfeiltasten am Brett, solange sie offen ist
  $effect(() => {
    if (beutePgn && !ergebnis) diebVorschau.setzen(spieler, farbe, beutePgn.wurzel)
    else diebVorschau.leeren()
    return () => diebVorschau.leeren()
  })
  let ziel = $state('neu')
  let zielName = $state('')
  /** Ordner für ein neues Repertoire, vorgeschlagen wird der Ordner der Farbe */
  let zielOrdner = $state<string | undefined>(undefined)
  /** Karten des Ziel-Repertoires: Mit ihnen wird die Beute verglichen */
  const zielKarten = $derived.by(() => {
    const r = bibliothek.repertoires.find((x) => x.id === ziel)
    return r ? bibliothek.kartenVon(r) : []
  })
  const vorschau = $derived(karten ? vergleicheMitKartei(zielKarten, [karten]) : null)

  function zeigen(z: GeklauterZug) {
    brett?.setzeLinie(z.knoten.pfad, farbe)
  }

  function prozent(a: number, b: number): string {
    return `${Math.round((100 * a) / Math.max(1, b))} %`
  }

  let exportMeldung = $state<string | null>(null)
  let studieOffen = $state(false)
  /** Lädt die Beute als PGN-Datei herunter, ein Kapitel pro Eröffnung */
  async function pgnExport() {
    if (!beutePgn) return
    const kapitel = await repertoireExportieren(beutePgn.wurzel, { titel: t(`Repertoire von ${spieler}`, `Repertoire of ${spieler}`), farbe })
    exportMeldung = kapitelMeldung(kapitel)
  }

  // Ein neues Repertoire heißt wie die Person, deren Partien geladen sind
  $effect(() => {
    zielName = t(`Repertoire von ${spieler}`, `Repertoire of ${spieler}`)
  })

  async function uebernehmen() {
    if (!vorschau || !karten) return
    fehler = null
    try {
      const id = await zielRepertoire(ziel, zielName, farbe, zielOrdner)
      const name = bibliothek.repertoires.find((r) => r.id === id)?.name ?? zielName
      const { neu, vorhanden } = await bibliothek.linienAufnehmen(id, karten.karten, vorschau.neu)
      bibliothek.waehlen(id)
      ergebnis = t(
        `${neu} ${neu === 1 ? 'neue Karte' : 'neue Karten'} aus dem Repertoire von ${spieler} stehen jetzt in „${name}“.` +
          (vorhanden ? ` ${vorhanden} ${vorhanden === 1 ? 'Stellung hattest' : 'Stellungen hattest'} du schon, sie behalten ihren Lernstand.` : ''),
        `${neu} new ${neu === 1 ? 'card' : 'cards'} from ${spieler}’s repertoire are now in “${nameAnzeige(name)}”.` +
          (vorhanden ? ` You already had ${vorhanden} ${vorhanden === 1 ? 'position' : 'positions'}, they keep their progress.` : ''),
      )
      fertig(farbe)
    } catch (f) {
      fehler = t(`Die Karten konnten nicht gespeichert werden: ${(f as Error).message}`, `The cards could not be saved: ${(f as Error).message}`)
    }
  }
</script>

{#snippet zweig(liste: GeklauterZug[])}
  <ul>
    {#each liste as z (z.knoten.san)}
      <li>
        <button type="button" class="zug" class:eigen={z.eigener} class:aktiv={z.knoten.pfad.join(' ') === aktiv} onclick={() => zeigen(z)}>
          <span class="san">{zugMitNummer(z.knoten.pfad)}</span>
          {#if z.eigener}
            <span class="info">{prozent(z.knoten.n, z.vorher.n)} {t('gespielt', 'played')} · {prozent(z.knoten.punkte, z.knoten.n)} {t('Punkte', 'score')}</span>
          {:else}
            <span class="info">{z.knoten.n} {z.knoten.n === 1 ? 'Partie' : 'Partien'}</span>
          {/if}
        </button>
        {#if z.kinder.length}{@render zweig(z.kinder)}{/if}
      </li>
    {/each}
  </ul>
{/snippet}

<section class="dieb">
  <div class="kopf">
    <h3>{t('Repertoire von einem Spieler übernehmen', 'Copy a repertoire from a player')}</h3>
    <button type="button" class="schliessen" onclick={schliessen} aria-label={t('Schließen', 'Close')}>×</button>
  </div>

  {#if ergebnis}
    <p class="meldung gut">{ergebnis}</p>
    <div class="knoepfe">
      <button type="button" class="primaer" onclick={schliessen}>{t('Zum Repertoire', 'Go to repertoire')}</button>
      <button type="button" onclick={zurueck}>{t('Von noch jemandem übernehmen', 'Copy from someone else')}</button>
    </div>
  {:else if baum && beute && karten && vorschau}
    <p class="leise">
      {#if sprache.aktuell === 'en'}{baum.partien} games by <strong>{spieler}</strong> as {farbeText(farbe)}.{:else}{baum.partien} Partien von <strong>{spieler}</strong> mit {farbeText(farbe)}.{/if}
      <button type="button" class="link" onclick={zurueck}>{t('Andere Person oder Farbe', 'Other person or color')}</button>
    </p>

    <label class="feld">
      <span>{t('Einstieg', 'Start')}</span>
      <select bind:value={start}>
        {#each startOptionen as o (o.wert)}
          <option value={o.wert}>{o.text}</option>
        {/each}
      </select>
    </label>

    <div class="feld">
      <span>{t(`Welcher Zug, wenn ${spieler} am Zug ist`, `Which move when ${spieler} is to move`)}</span>
      <div class="umschalter" role="group" aria-label={t('Auswahl der Züge', 'Move choice')}>
        {#each MODI as m (m.id)}
          <button type="button" class:aktiv={modus === m.id} onclick={() => (modus = m.id)}>{m.name()}</button>
        {/each}
      </div>
      <small>{t('Genommen wird', 'Taken is')}, {MODI.find((m) => m.id === modus)!.text(spieler)}.</small>
    </div>

    <div class="regler">
      <label>
        <span>{t('bis Zug', 'up to move')} <strong>{bisZug}</strong></span>
        <input type="range" min="3" max="20" bind:value={bisZug} />
      </label>
      <label>
        <span>{t('ab', 'from')} <strong>{minPartien}</strong> {minPartien === 1 ? t('Partie', 'game') : t('Partien', 'games')}</span>
        <input type="range" min="1" max="20" bind:value={minPartien} />
      </label>
    </div>

    {#if beute.zuege.length || beute.startKette.length}
      <div class="baum" bind:this={baumElement}>
        {#if beute.startKette.length}
          <p class="einstieg">{t('Ab', 'From')} {zugMitNummer(beute.startKette.at(-1)!.knoten.pfad)}, {t('erreicht in', 'reached in')} {mehrzahl(beute.partien, 'Partie', 'Partien', 'game', 'games')}</p>
        {/if}
        {#if beute.zuege.length}
          {@render zweig(beute.zuege)}
        {:else}
          <p class="leise">{t('Danach gibt es keinen Zug, der oft genug vorkam. Senke die Mindestzahl.', 'After that no move came up often enough. Lower the minimum.')}</p>
        {/if}
      </div>
      <p class="leise klein">
        {t(
          `Ein Klick auf einen Zug zeigt die Stellung auf dem Brett. Fett sind die Züge von ${spieler}, die du lernst. Mit ← → gehst du durch die Linien, mit ↑ ↓ wechselst du die Variante.`,
          `Click a move to show the position on the board. ${spieler}’s moves, which you will learn, are bold. Use ← → to step through the lines and ↑ ↓ to switch variation.`,
        )}
      </p>
    {:else}
      <p class="leise">{t('Mit dieser Mindestzahl bleibt keine Linie übrig. Senke sie oder lade mehr Partien.', 'No line is left with this minimum. Lower it or load more games.')}</p>
    {/if}

    <div class="bilanz">
      <div><strong>{vorschau.neu.length}</strong><span>{t('neu', 'new')}</span></div>
      <div><strong>{vorschau.vorhanden}</strong><span>{t('schon da', 'already there')}</span></div>
      <div class:warn={vorschau.abweichend.length > 0}><strong>{vorschau.abweichend.length}</strong><span>{t('abweichend', 'different')}</span></div>
    </div>
    {#if vorschau.abweichend.length}
      <details class="hinweise warn">
        <summary>
          {t(
            `In ${vorschau.abweichend.length} ${vorschau.abweichend.length === 1 ? 'Stellung spielst du' : 'Stellungen spielst du'} in diesem Repertoire etwas anderes. Das bleibt so. Ein neues Repertoire übernimmt alles.`,
            `In ${mehrzahl(vorschau.abweichend.length, '', '', 'position', 'positions')} you play something else in this repertoire. That stays. A new repertoire takes everything.`,
          )}
        </summary>
        <ul>
          {#each vorschau.abweichend as a, i (i)}
            <li>{a.linie || t('Grundstellung', 'Starting position')}: {t('du', 'you')} {a.alt}, {spieler} {a.neu}</li>
          {/each}
        </ul>
        {#if vorschau.folgekarten}
          <p>{t(`${vorschau.folgekarten} Folgekarten dahinter werden deshalb nicht übernommen.`, `${vorschau.folgekarten} follow-up cards behind them are therefore not added.`)}</p>
        {/if}
      </details>
    {/if}

    <RepertoireZiel {farbe} bind:name={zielName} bind:wahl={ziel} bind:ordner={zielOrdner} />
    {#if fehler}<p class="meldung schlecht">{fehler}</p>{/if}
    <div class="knoepfe">
      <button type="button" class="primaer" disabled={!vorschau.neu.length && !vorschau.vorhanden} onclick={uebernehmen}>
        {t(`${vorschau.neu.length} ${vorschau.neu.length === 1 ? 'Karte' : 'Karten'} übernehmen`, `Add ${mehrzahl(vorschau.neu.length, '', '', 'card', 'cards')}`)}
      </button>
      <button type="button" onclick={pgnExport} title={t('Für eine Lichess-Studie oder ChessBase: ein Kapitel pro Eröffnung', 'For a Lichess study or ChessBase: one chapter per opening')}>↓ {t('Als PGN-Datei', 'As PGN file')}</button>
      <button type="button" onclick={() => (studieOffen = !studieOffen)} aria-expanded={studieOffen}>→ {t('Als Lichess-Studie', 'As Lichess study')}</button>
    </div>
    {#if exportMeldung}<p class="meldung">{exportMeldung}</p>{/if}
    {#if studieOffen && beutePgn}
      {@const wurzel = beutePgn.wurzel}
      <LichessStudie wurzel={() => wurzel} titel={t(`Repertoire von ${spieler}`, `Repertoire of ${spieler}`)} {farbe} schliessen={() => (studieOffen = false)} />
    {/if}
  {:else}
    <p class="leise">
      {t('Gib den Lichess-Namen von jemandem ein. Zugkraft lädt die Partien und baut daraus das Repertoire, das diese Person wirklich spielt.', 'Enter someone’s Lichess name. Zugkraft loads their games and builds the repertoire this person really plays.')}
    </p>
    <form
      onsubmit={(e) => {
        e.preventDefault()
        if (nameGueltig && tempo.length && !laedt) void laden()
      }}
    >
      <label class="feld">
        <span>{t('Lichess-Name', 'Lichess name')}</span>
        <input type="text" bind:value={name} oninput={() => (fehler = null)} placeholder={t('etwa DrNykterstein', 'e.g. DrNykterstein')} autocomplete="off" spellcheck="false" disabled={laedt} />
      </label>

      <div class="feld">
        <span>{t('Repertoire mit', 'Repertoire as')}</span>
        <div class="umschalter" role="group" aria-label={t('Farbe', 'Color')}>
          {#each ['white', 'black'] as const as f (f)}
            <button type="button" class:aktiv={farbe === f} disabled={laedt} onclick={() => (farbe = f)}>{farbeText(f)}</button>
          {/each}
        </div>
      </div>

      <div class="feld">
        <span>{t('Zeitkontrollen', 'Time controls')}</span>
        <div class="tempi">
          {#each TEMPI as tp (tp.id)}
            <label><input type="checkbox" checked={tempo.includes(tp.id)} disabled={laedt} onchange={() => tempoUmschalten(tp.id)} /> {tp.name()}</label>
          {/each}
        </div>
      </div>

      <label class="feld">
        <span>{t('Partien', 'Games')}</span>
        <select bind:value={anzahl} disabled={laedt}>
          {#each [100, 300, 1000] as n (n)}<option value={n}>{t(`die letzten ${n}`, `the last ${n}`)}</option>{/each}
        </select>
      </label>

      {#if laedt}
        <div class="fortschritt">
          <div class="spur"><div class="balken" style:width="{(100 * geladen) / anzahl}%"></div></div>
          <span>{t(`${geladen} von höchstens ${anzahl} Partien geladen`, `${geladen} of at most ${anzahl} games loaded`)}</span>
          <button type="button" onclick={() => abbruch?.abort()}>{t('Abbrechen', 'Cancel')}</button>
        </div>
      {:else}
        <button type="submit" class="primaer breit" disabled={!nameGueltig || !tempo.length}>{t('Partien laden', 'Load games')}</button>
        {#if !anmeldung.token}
          <p class="leise klein">{t('Ohne Anmeldung liefert Lichess etwa 20 Partien pro Sekunde, angemeldet geht es schneller.', 'Without sign-in Lichess delivers about 20 games per second, signed in it is faster.')}</p>
        {/if}
      {/if}
    </form>
    {#if fehler}<p class="meldung schlecht">{fehler}</p>{/if}
  {/if}
</section>

<style>
  .dieb {
    margin: 0.9rem 0;
    padding: 0.9rem;
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
  }
  .kopf {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.7rem;
  }
  h3 {
    margin: 0;
    font-size: var(--schrift-klein);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
  }
  .schliessen {
    border: none;
    background: none;
    font-size: 1.2rem;
    line-height: 1;
    padding: 0.1rem 0.4rem;
    color: var(--text-leise);
  }
  .leise {
    color: var(--text-leise);
    font-size: var(--schrift-neben);
    margin: 0.6rem 0;
  }
  .klein {
    font-size: var(--schrift-klein);
  }
  .link {
    border: none;
    background: none;
    padding: 0;
    color: var(--akzent);
    font-size: inherit;
    text-decoration: underline;
  }
  .feld {
    display: block;
    margin: 0.7rem 0;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .feld > span {
    display: block;
    margin-bottom: 0.3rem;
  }
  .feld small {
    display: block;
    margin-top: 0.3rem;
    font-size: var(--schrift-klein);
  }
  input[type='text'],
  select {
    width: 100%;
    box-sizing: border-box;
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    color: var(--text);
    padding: 0.45rem 0.6rem;
    font: inherit;
    font-size: var(--schrift-text);
  }
  input[type='text']:focus {
    outline: none;
    border-color: var(--akzent);
  }
  .umschalter {
    display: flex;
    gap: 0.25rem;
    padding: 3px;
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 999px;
  }
  .umschalter button {
    flex: 1;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--text-leise);
    padding: 0.3rem 0.5rem;
    font-size: var(--schrift-neben);
  }
  .umschalter button.aktiv {
    background: var(--flaeche-hover);
    color: var(--text);
  }
  .tempi {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.9rem;
    color: var(--text);
  }
  .regler {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.8rem;
    margin: 0.7rem 0;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .regler label span {
    display: block;
  }
  .regler strong {
    color: var(--text);
  }
  .regler input {
    width: 100%;
    accent-color: var(--akzent);
  }
  .breit {
    width: 100%;
  }
  .fortschritt {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.35rem 0.6rem;
    align-items: center;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .spur {
    grid-column: 1 / -1;
    height: 6px;
    background: var(--grund);
    border-radius: 999px;
    overflow: hidden;
  }
  .balken {
    height: 100%;
    background: var(--akzent);
    transition: width 0.2s;
  }
  .baum {
    max-height: 18rem;
    overflow-y: auto;
    padding: 0.4rem 0.5rem;
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
  }
  .einstieg {
    margin: 0.2rem 0 0.3rem;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .baum ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .baum ul ul {
    margin-left: 0.55rem;
    padding-left: 0.55rem;
    border-left: 1px solid var(--rand);
  }
  .zug {
    display: flex;
    justify-content: space-between;
    gap: 0.6rem;
    width: 100%;
    text-align: left;
    background: none;
    border: none;
    padding: 0.15rem 0.3rem;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .zug:hover {
    background: var(--flaeche-hover);
  }
  .zug.aktiv {
    background: var(--flaeche-hover);
    outline: 1px solid var(--akzent);
  }
  .zug.eigen {
    color: var(--text);
    font-weight: 600;
  }
  .zug.eigen .san {
    color: var(--akzent);
  }
  .info {
    font-weight: 400;
    font-size: var(--schrift-klein);
    color: var(--text-sehr-leise);
    white-space: nowrap;
  }
  .bilanz {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.4rem;
    margin: 0.9rem 0 0.6rem;
  }
  .bilanz div {
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    padding: 0.45rem 0.6rem;
  }
  .bilanz strong {
    display: block;
    font-size: 1.15rem;
  }
  .bilanz span {
    font-size: var(--schrift-klein);
    color: var(--text-leise);
  }
  .bilanz .warn strong,
  .hinweise.warn summary {
    color: var(--warnung);
  }
  .hinweise {
    margin: 0.5rem 0;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .hinweise summary {
    cursor: pointer;
  }
  .hinweise ul {
    margin: 0.35rem 0;
    padding-left: 1.1rem;
    font-size: var(--schrift-neben);
  }
  .knoepfe {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.8rem;
  }
  .meldung {
    font-size: var(--schrift-text);
    margin: 0.7rem 0 0;
  }
  .meldung.gut {
    color: var(--gut);
  }
  .meldung.schlecht {
    color: var(--schlecht);
  }
</style>

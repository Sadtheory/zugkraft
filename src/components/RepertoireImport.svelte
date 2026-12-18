<!--
  Repertoire importieren: aus einer Lichess-Studie oder aus PGN (Datei oder Text),
  jeweils mit allen Varianten. Vor dem Übernehmen zeigt eine Vorschau, was neu ist
  und wo die PGN dem bestehenden Repertoire widerspricht.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import RepertoireZiel, { zielRepertoire } from './RepertoireZiel.svelte'
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import { gemeinsamerAnfang } from '../repertoire/kapitel'
  import { anmeldung } from '../lichess/anmeldung.svelte'
  import { kapitelAlsPgn, LichessFehler, studieAlsPgn, studienLink, studienVon, type StudienInfo } from '../lichess/api'
  import { anzahlLinien, kartenAusPartie, lesePgn, partieName, vermuteteFarbe, type PgnPartie } from '../repertoire/pgn'
  import type { Farbe } from '../repertoire/typen'
  import { vergleicheMitKartei } from '../repertoire/vorschau'

  interface Props {
    /** schließt den Import, etwa nach dem Übernehmen */
    schliessen: () => void
  }

  let { schliessen }: Props = $props()

  const MAX_DATEIGROESSE = 10 * 1024 * 1024

  interface Kapitel {
    partie: PgnPartie
    name: string
    eroeffnung?: string
    aktiv: boolean
    farbe: Farbe
  }

  let quelle = $state<'lichess' | 'pgn'>('lichess')
  let link = $state('')
  let studien = $state<StudienInfo[] | null>(null)
  let studienFehler = $state<string | null>(null)
  let studienLaedt = $state(false)
  let pgnText = $state('')
  let dateiwahl = $state<HTMLInputElement | null>(null)
  let laedt = $state(false)
  let fehler = $state<string | null>(null)
  let herkunft = $state('')
  let kapitel = $state<Kapitel[]>([])
  let uebersprungen = $state<string[]>([])
  let ergebnis = $state<string | null>(null)

  // Eigene Studien laden, sobald man angemeldet ist und den Lichess-Weg wählt
  $effect(() => {
    if (quelle === 'lichess' && anmeldung.benutzer && studien === null) void studienLaden(anmeldung.benutzer)
  })

  async function studienLaden(benutzer: string) {
    studien = []
    studienLaedt = true
    try {
      studien = await studienVon(benutzer, anmeldung.token)
    } catch (f) {
      studienFehler = lichessText(f)
    } finally {
      studienLaedt = false
    }
  }

  function lichessText(f: unknown): string {
    if (f instanceof LichessFehler) {
      if (f.status === 404 || f.status === 403 || f.status === 401) {
        return anmeldung.token
          ? 'Diese Studie gibt es nicht, oder sie ist privat und gehört jemand anderem.'
          : 'Diese Studie gibt es nicht, oder sie ist privat. Für deine privaten Studien melde dich oben mit Lichess an.'
      }
      if (f.status === 429) return 'Lichess bremst gerade die Anfragen. Versuch es in einer Minute noch einmal.'
      return `Lichess antwortet mit Fehler ${f.status}.`
    }
    return 'Lichess ist gerade nicht erreichbar. Prüfe deine Internetverbindung.'
  }

  /** Bereitet die gelesenen Partien als Kapitel für die Vorschau auf */
  function vorbereiten(partien: PgnPartie[], ausStudie: boolean) {
    uebersprungen = []
    const liste: Kapitel[] = []
    partien.forEach((partie, i) => {
      const name = partieName(partie, i + 1)
      if (partie.eigeneStartstellung) {
        uebersprungen.push(`„${name}“ beginnt nicht in der Grundstellung.`)
        return
      }
      if (!partie.wurzel.kinder.length) {
        uebersprungen.push(`„${name}“ enthält keine lesbaren Züge.`)
        return
      }
      // Studienkapitel heißen meist nach der Linie, bei Partien ist der Opening-Kopf genauer
      const { Opening, ChapterName, Event } = partie.kopf
      const benannt = !!ChapterName || (!!Event && Event !== '?')
      const eroeffnung =
        ausStudie && benannt ? name : Opening && Opening !== '?' ? Opening : benannt ? name : undefined
      liste.push({ partie, name, eroeffnung, aktiv: true, farbe: vermuteteFarbe(partie) })
    })
    kapitel = liste
    if (!liste.length && !uebersprungen.length) fehler = 'In diesem Text wurden keine Züge gefunden.'
  }

  function zuruecksetzen() {
    fehler = null
    ergebnis = null
    kapitel = []
    uebersprungen = []
  }

  async function studieLaden(id?: string) {
    zuruecksetzen()
    const ziel = id ? { studie: id } : studienLink(link)
    if (!ziel) {
      fehler = 'Das sieht nicht nach einem Studien-Link aus. Er hat die Form lichess.org/study/… .'
      return
    }
    laedt = true
    try {
      const text = ziel.kapitel
        ? await kapitelAlsPgn(ziel.studie, ziel.kapitel, anmeldung.token)
        : await studieAlsPgn(ziel.studie, anmeldung.token)
      const partien = lesePgn(text)
      herkunft = partien[0]?.kopf.StudyName ?? studien?.find((s) => s.id === ziel.studie)?.name ?? 'Lichess-Studie'
      vorbereiten(partien, true)
    } catch (f) {
      fehler = lichessText(f)
    } finally {
      laedt = false
    }
  }

  async function dateienGewaehlt(ereignis: Event) {
    const eingabe = ereignis.currentTarget as HTMLInputElement
    const dateien = [...(eingabe.files ?? [])]
    eingabe.value = ''
    if (!dateien.length) return
    zuruecksetzen()
    const zuGross = dateien.find((d) => d.size > MAX_DATEIGROESSE)
    if (zuGross) {
      fehler = `${zuGross.name} ist größer als 10 MB. Für ein Repertoire reicht meist eine kleinere Datei.`
      return
    }
    const texte = await Promise.all(dateien.map((d) => d.text()))
    herkunft = dateien.map((d) => d.name).join(', ')
    vorbereiten(lesePgn(texte.join('\n\n')), false)
  }

  function textEinlesen() {
    zuruecksetzen()
    herkunft = 'eingefügter Text'
    vorbereiten(lesePgn(pgnText), false)
  }

  // Karten je Kapitel, abhängig von der gewählten Farbe
  const proKapitel = $derived(kapitel.map((k) => kartenAusPartie(k.partie, k.farbe, k.eroeffnung)))

  /** Vergleich aller gewählten Kapitel mit der Kartei */
  // Ziel-Repertoire: die Farbe der meisten gewählten Kapitel
  const zielFarbe = $derived<Farbe>(
    kapitel.filter((k) => k.aktiv && k.farbe === 'black').length > kapitel.filter((k) => k.aktiv && k.farbe === 'white').length
      ? 'black'
      : 'white',
  )
  let ziel = $state(bibliothek.aktiv?.id ?? 'neu')
  let zielName = $state('')
  /** Karten des Ziel-Repertoires: Mit ihnen wird der Import verglichen */
  const zielKarten = $derived.by(() => {
    const r = bibliothek.repertoires.find((x) => x.id === ziel)
    return r ? bibliothek.kartenVon(r) : []
  })
  const vorschau = $derived(vergleicheMitKartei(zielKarten, proKapitel.filter((_, i) => kapitel[i].aktiv)))

  const fehlerListe = $derived(kapitel.flatMap((k) => (k.aktiv ? k.partie.fehler.map((f) => `${k.name}: ${f}`) : [])))

  $effect(() => {
    zielName = herkunft && herkunft !== 'eingefügter Text' ? herkunft.replace(/\.pgn$/i, '') : 'Neues Repertoire'
  })

  /**
   * Kapitel einer Studie werden Kapitel im Repertoire, wenn jedes mit eigenen Zügen
   * beginnt, etwa "gegen Sizilianisch" ab 1. e4 c5. Haben zwei denselben Anfang,
   * bekommt nur das erste ein Kapitel.
   */
  const studienKapitel = $derived.by(() => {
    const gewaehlt = kapitel.map((k, i) => ({ k, karten: proKapitel[i] })).filter(({ k }) => k.aktiv && k.farbe === zielFarbe)
    if (gewaehlt.length < 2) return []
    const belegt = new Set<string>()
    return gewaehlt.flatMap(({ k, karten }) => {
      const linie = gemeinsamerAnfang(karten.karten)
      if (!linie.length || belegt.has(linie.join(' '))) return []
      belegt.add(linie.join(' '))
      return [{ name: k.name, linie }]
    })
  })
  let kapitelUebernehmen = $state(true)

  async function uebernehmen() {
    fehler = null
    try {
      const id = await zielRepertoire(ziel, zielName, zielFarbe)
      const alle = proKapitel.filter((_, i) => kapitel[i].aktiv).flatMap((k) => k.karten)
      const { neu } = await bibliothek.linienAufnehmen(id, alle, vorschau.neu)
      const rep = bibliothek.repertoires.find((r) => r.id === id)
      let angelegt = 0
      if (kapitelUebernehmen && rep) {
        for (const k of studienKapitel) {
          if (rep.kapitel.some((x) => x.linie.join(' ') === k.linie.join(' '))) continue
          await bibliothek.kapitelAnlegen(id, k.name, k.linie)
          angelegt++
        }
      }
      bibliothek.waehlen(id)
      ergebnis =
        `${neu} ${neu === 1 ? 'neue Karte' : 'neue Karten'} in „${rep?.name ?? zielName}“ übernommen.` +
        (angelegt ? ` ${angelegt} ${angelegt === 1 ? 'Kapitel' : 'Kapitel'} aus der Studie angelegt.` : '')
      kapitel = []
    } catch (f) {
      fehler = `Die Karten konnten nicht gespeichert werden: ${(f as Error).message}`
    }
  }

  function anzahl(n: number, eins: string, mehr: string): string {
    return `${n} ${n === 1 ? eins : mehr}`
  }

  function datum(ms: number): string {
    return new Date(ms).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })
  }
</script>

<section class="import">
  <div class="kopf">
    <h3>Linien importieren</h3>
    <button type="button" class="schliessen" onclick={schliessen} aria-label="Import schließen">×</button>
  </div>

  {#if ergebnis}
    <p class="meldung gut">{ergebnis}</p>
    <div class="knoepfe">
      <button type="button" class="primaer" onclick={schliessen}>Zum Repertoire</button>
      <button type="button" onclick={zuruecksetzen}>Noch mehr importieren</button>
    </div>
  {:else if kapitel.length}
    <!-- Vorschau -->
    <p class="leise">Quelle: {herkunft}. Wähle die Kapitel und für jedes die Farbe, die du spielst.</p>
    <ul class="kapitel">
      {#each kapitel as k, i (i)}
        <li class:aus={!k.aktiv}>
          <label class="wahl">
            <input type="checkbox" bind:checked={k.aktiv} />
            <span class="name">{k.name}</span>
          </label>
          <span class="zahlen">
            {anzahl(anzahlLinien(k.partie.wurzel), 'Linie', 'Linien')} · {anzahl(proKapitel[i].karten.length, 'Karte', 'Karten')}
          </span>
          <select bind:value={k.farbe} disabled={!k.aktiv} aria-label="Farbe für {k.name}">
            <option value="white">als Weiß</option>
            <option value="black">als Schwarz</option>
          </select>
        </li>
      {/each}
    </ul>

    <div class="bilanz">
      <div><strong>{vorschau.neu.length}</strong><span>neu</span></div>
      <div><strong>{vorschau.vorhanden}</strong><span>schon da</span></div>
      <div class:warn={vorschau.abweichend.length > 0}><strong>{vorschau.abweichend.length}</strong><span>abweichend</span></div>
    </div>

    {#if vorschau.abweichend.length}
      <details class="hinweise warn">
        <summary>
          {vorschau.abweichend.length === 1
            ? 'In 1 Stellung lernst du in diesem Repertoire schon einen anderen Zug. Sie bleibt unverändert.'
            : `In ${vorschau.abweichend.length} Stellungen lernst du in diesem Repertoire schon einen anderen Zug. Sie bleiben unverändert.`}
        </summary>
        <ul>
          {#each vorschau.abweichend.slice(0, 8) as a, i (i)}
            <li>Nach {a.linie || 'Grundstellung'}: du spielst {a.alt}, die PGN {a.neu}</li>
          {/each}
          {#if vorschau.abweichend.length > 8}<li>und {vorschau.abweichend.length - 8} weitere</li>{/if}
        </ul>
        {#if vorschau.folgekarten}
          <p>Die {anzahl(vorschau.folgekarten, 'Karte', 'Karten')} hinter diesen Zügen übernimmt Zugkraft deshalb auch nicht.</p>
        {/if}
        <p>Wenn du den Zug aus der PGN willst, stell ihn im Repertoire-Baum um und importiere danach noch einmal.</p>
      </details>
    {/if}
    {#if vorschau.mehrdeutig.length}
      <details class="hinweise">
        <summary>
          In {anzahl(vorschau.mehrdeutig.length, 'Stellung', 'Stellungen')} stehen mehrere eigene Züge. Übernommen wird jeweils der erste.
        </summary>
        <ul>
          {#each vorschau.mehrdeutig.slice(0, 8) as m, i (i)}
            <li>Nach {m.linie || 'Grundstellung'}: {m.genommen} statt {m.verworfen}</li>
          {/each}
          {#if vorschau.mehrdeutig.length > 8}<li>und {vorschau.mehrdeutig.length - 8} weitere</li>{/if}
        </ul>
      </details>
    {/if}
    {#if fehlerListe.length || uebersprungen.length}
      <details class="hinweise">
        <summary>{anzahl(fehlerListe.length + uebersprungen.length, 'Problem', 'Probleme')} beim Lesen</summary>
        <ul>
          {#each [...uebersprungen, ...fehlerListe].slice(0, 8) as f, i (i)}<li>{f}</li>{/each}
        </ul>
      </details>
    {/if}

    <RepertoireZiel farbe={zielFarbe} bind:name={zielName} bind:wahl={ziel} />
    {#if studienKapitel.length}
      <label class="kapitelwahl">
        <input type="checkbox" bind:checked={kapitelUebernehmen} />
        {studienKapitel.length} Kapitel der Studie als Kapitel im Repertoire anlegen
      </label>
    {/if}
    <div class="knoepfe">
      <button type="button" class="primaer" onclick={uebernehmen} disabled={!vorschau.neu.length && !vorschau.vorhanden}>
        {vorschau.neu.length ? `${anzahl(vorschau.neu.length, 'Karte', 'Karten')} übernehmen` : vorschau.vorhanden ? 'Ins Repertoire aufnehmen' : 'Nichts Neues'}
      </button>
      <button type="button" onclick={zuruecksetzen}>Andere Quelle</button>
    </div>
    {#if fehler}<p class="meldung schlecht">{fehler}</p>{/if}
  {:else}
    <!-- Quelle wählen -->
    <div class="umschalter" role="group" aria-label="Quelle">
      <button type="button" class:aktiv={quelle === 'lichess'} onclick={() => (quelle = 'lichess')}>Lichess-Studie</button>
      <button type="button" class:aktiv={quelle === 'pgn'} onclick={() => (quelle = 'pgn')}>PGN</button>
    </div>

    {#if quelle === 'lichess'}
      <label class="feld">
        <span>Link zur Studie oder zu einem Kapitel</span>
        <input
          type="text"
          bind:value={link}
          placeholder="https://lichess.org/study/…"
          onkeydown={(e) => e.key === 'Enter' && studieLaden()}
        />
      </label>
      <button type="button" class="primaer breit" onclick={() => studieLaden()} disabled={laedt || !link.trim()}>
        {laedt ? 'Lade …' : 'Studie laden'}
      </button>

      {#if anmeldung.benutzer}
        <h4>Deine Studien</h4>
        {#if studienFehler}
          <p class="leise">{studienFehler}</p>
        {:else if studienLaedt}
          <p class="leise">Lade …</p>
        {:else if !studien?.length}
          <p class="leise">Auf deinem Konto gibt es keine Studien.</p>
        {:else}
          <ul class="studien">
            {#each studien ?? [] as s (s.id)}
              <li>
                <button type="button" onclick={() => studieLaden(s.id)} disabled={laedt}>
                  <span class="name">{s.name}</span>
                  <span class="leise">{datum(s.updatedAt)}</span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      {:else}
        <p class="leise">Öffentliche Studien gehen ohne Anmeldung. Meldest du dich oben mit Lichess an, erscheinen hier auch deine privaten Studien.</p>
      {/if}
    {:else}
      <button type="button" class="breit" onclick={() => dateiwahl?.click()}>PGN-Datei wählen</button>
      <input bind:this={dateiwahl} type="file" accept=".pgn,application/x-chess-pgn,text/plain" multiple onchange={dateienGewaehlt} hidden />
      <label class="feld">
        <span>oder PGN hier einfügen</span>
        <textarea bind:value={pgnText} rows="6" placeholder="1. e4 c5 (1... e5 2. Nf3) 2. Nf3 d6 *"></textarea>
      </label>
      <button type="button" class="primaer breit" onclick={textEinlesen} disabled={!pgnText.trim()}>Einlesen</button>
      <p class="leise">Varianten in Klammern werden zu eigenen Linien, Kommentare in geschweiften Klammern erscheinen im Training als Erklärung.</p>
    {/if}

    {#if fehler}<p class="meldung schlecht">{fehler}</p>{/if}
    {#if uebersprungen.length}
      <!-- Hier landet man nur, wenn kein Kapitel nutzbar war -->
      <p class="meldung schlecht">
        {uebersprungen.length === 1 ? 'Das Kapitel ließ' : `Keins der ${uebersprungen.length} Kapitel ließ`} sich als Repertoire nutzen.
        Zugkraft braucht Linien ab der Grundstellung, Aufgaben und Endspiele gehen deshalb nicht.
      </p>
      <details class="hinweise">
        <summary>Einzelheiten</summary>
        <ul>
          {#each uebersprungen.slice(0, 8) as u, i (i)}<li>{u}</li>{/each}
          {#if uebersprungen.length > 8}<li>und {uebersprungen.length - 8} weitere</li>{/if}
        </ul>
      </details>
    {/if}
  {/if}
</section>

<style>
  .import {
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
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
  }
  h4 {
    margin: 1.1rem 0 0.4rem;
    font-size: 0.85rem;
    color: var(--text-leise);
    font-weight: 600;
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
    font-size: 0.85rem;
    margin: 0.6rem 0;
  }
  .umschalter {
    display: flex;
    gap: 0.25rem;
    padding: 3px;
    margin-bottom: 0.8rem;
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
    padding: 0.3rem 0.6rem;
  }
  .umschalter button.aktiv {
    background: var(--flaeche-hover);
    color: var(--text);
  }
  .feld {
    display: block;
    margin: 0.6rem 0;
    font-size: 0.85rem;
    color: var(--text-leise);
  }
  .feld span {
    display: block;
    margin-bottom: 0.3rem;
  }
  input[type='text'],
  textarea {
    width: 100%;
    box-sizing: border-box;
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    color: var(--text);
    padding: 0.5rem 0.6rem;
    font: inherit;
    font-size: 0.88rem;
  }
  textarea {
    resize: vertical;
    font-family: ui-monospace, monospace;
  }
  input[type='text']:focus,
  textarea:focus {
    outline: none;
    border-color: var(--akzent);
  }
  .breit {
    width: 100%;
  }
  .studien {
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: 14rem;
    overflow-y: auto;
  }
  .studien button {
    width: 100%;
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    text-align: left;
    background: none;
    border-color: transparent;
    padding: 0.4rem 0.5rem;
  }
  .studien button:hover:not(:disabled) {
    background: var(--flaeche-hover);
  }
  .studien .leise {
    margin: 0;
    white-space: nowrap;
    font-size: 0.78rem;
  }
  .kapitelwahl {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.85rem;
    margin-bottom: 0.5rem;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .kapitel {
    list-style: none;
    margin: 0.4rem 0 0;
    padding: 0;
    max-height: 16rem;
    overflow-y: auto;
  }
  .kapitel li {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.15rem 0.5rem;
    align-items: center;
    padding: 0.45rem 0;
    border-bottom: 1px solid var(--rand);
  }
  .kapitel li.aus {
    opacity: 0.5;
  }
  .wahl {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    min-width: 0;
    font-size: 0.9rem;
  }
  .zahlen {
    grid-column: 1;
    padding-left: 1.5rem;
    font-size: 0.78rem;
    color: var(--text-sehr-leise);
  }
  .kapitel select {
    grid-column: 2;
    grid-row: 1 / span 2;
    font-size: 0.82rem;
    padding: 0.25rem 0.4rem;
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
    font-size: 0.75rem;
    color: var(--text-leise);
  }
  .bilanz .warn strong,
  .hinweise.warn summary {
    color: #fbbf24;
  }
  .hinweise {
    margin: 0.5rem 0;
    font-size: 0.82rem;
    color: var(--text-leise);
  }
  .hinweise summary {
    cursor: pointer;
  }
  .hinweise ul {
    margin: 0.35rem 0;
    padding-left: 1.1rem;
    font-size: 0.8rem;
    color: var(--text-leise);
  }
  .hinweise p {
    margin: 0.3rem 0 0;
  }
  .knoepfe {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.8rem;
  }
  .meldung {
    font-size: 0.88rem;
    margin: 0.7rem 0 0;
  }
  .meldung.gut {
    color: var(--gut);
  }
  .meldung.schlecht {
    color: var(--schlecht);
  }
</style>

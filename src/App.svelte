<!--
  Hauptkomponente: Brett in der Mitte, links Züge, rechts Analyse und Explorer
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { farbeText, nameAnzeige, sprache, t } from './sprache/sprache.svelte'
  import { tick, untrack } from 'svelte'
  import Schachbrett from './components/Schachbrett.svelte'
  import Explorer from './components/Explorer.svelte'
  import TheorieAnalyse from './components/TheorieAnalyse.svelte'
  import Training from './components/Training.svelte'
  import RepertoireEditor from './components/RepertoireEditor.svelte'
  import RepertoireAbgleich from './components/RepertoireAbgleich.svelte'
  import EngineRegler from './components/EngineRegler.svelte'
  import EngineAnzeige from './components/EngineAnzeige.svelte'
  import Zugwahl, { type Fortsetzung } from './components/Zugwahl.svelte'
  import EroeffnungsBaum from './components/EroeffnungsBaum.svelte'
  import Rechtliches, { RECHTS_BEREICHE, type RechtsBereich } from './components/Rechtliches.svelte'
  import { baueBaum, findeKnoten } from './repertoire/baum'
  import { diebVorschau } from './analyse/diebVorschau.svelte'
  import { engine } from './engine/stockfish.svelte'
  import type { Vorgabe } from './components/Schachbrett.svelte'
  import type { BrettAnzeige } from './components/Training.svelte'
  import { anmeldung } from './lichess/anmeldung.svelte'
  import { FARBWELTEN, farbwelt } from './farbwelt.svelte'
  import { importNachAnmeldung } from './lichess/importWunsch'
  import { kartei } from './lernen/kartei.svelte'
  import { bibliothek } from './lernen/bibliothek.svelte'
  import { kartenAusLinie } from './repertoire/karten'
  import Willkommen from './components/Willkommen.svelte'
  import Umzug from './components/Umzug.svelte'
  import { ALTE_SEITE } from './umzug'
  import { beispielAnlegen } from './lernen/beispiel'
  import { sicherung } from './lernen/sicherung.svelte'
  import { tabsVerbinden } from './lernen/tabs'
  import { installation } from './pwa/installation.svelte'
  import type { Farbe } from './repertoire/typen'

  const STARTSTELLUNG = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  let fen = $state(STARTSTELLUNG)
  let verlauf = $state<string[]>([])
  /** gemerkte Linie ab der Grundstellung, reicht nach einem Zurücknehmen weiter als verlauf */
  let linie = $state<string[]>([])
  /** offenes Auswahlfenster, wenn es mehrere Fortsetzungen gibt */
  let zugwahl = $state<Fortsetzung[] | null>(null)
  /** Züge, die der Explorer für die Stellung auf dem Brett zeigt */
  let explorerZuege = $state<{ san: string; anteil: number }[]>([])
  let vorgabe = $state<Vorgabe | null>(null)
  let reiter = $state<'training' | 'repertoire' | 'analyse' | 'explorer'>('training')
  /** im Reiter "Partien": gegen das eigene Repertoire oder gegen die Meistertheorie */
  let partienGegen = $state<'repertoire' | 'theorie'>('repertoire')
  /** Farbe des Repertoires, das der Editor gerade zeigt */
  const repertoireFarbe = $derived<Farbe>(bibliothek.aktiv?.farbe ?? 'white')
  let brett = $state<ReturnType<typeof Schachbrett> | null>(null)
  let training = $state<ReturnType<typeof Training> | null>(null)
  let editor = $state<ReturnType<typeof RepertoireEditor> | null>(null)
  let trainingAnzeige = $state<BrettAnzeige | null>(null)
  let theorieAnalyse = $state<ReturnType<typeof TheorieAnalyse> | null>(null)
  let repertoireAbgleich = $state<ReturnType<typeof RepertoireAbgleich> | null>(null)
  let trainingLaeuft = $state(false)

  // Links stehen die Eröffnungen des geklauten Repertoires, sonst die des offenen Repertoires
  const eroeffnungsWurzel = $derived(
    diebVorschau.wurzel ?? (bibliothek.aktivKarten.length ? baueBaum(bibliothek.aktivKarten, repertoireFarbe) : null),
  )
  const eroeffnungsFarbe = $derived(diebVorschau.wurzel ? diebVorschau.farbe : repertoireFarbe)

  // Bibliothek und Kartei bleiben in Einklang: neue Karten ohne Repertoire bekommen eins,
  // gelöschte Karten verschwinden aus allen Repertoires
  // Nur Änderungen der Karten lösen den Abgleich aus. Eine Sicherung legt so erst die
  // Repertoires an und danach die Karten, ohne dass der Abgleich dazwischenfunkt.
  $effect(() => {
    const karten = kartei.karten
    if (kartei.geladen && bibliothek.geladen) untrack(() => void bibliothek.abgleichen(karten))
  })

  // Sobald es Karten gibt, bittet Zugkraft den Browser, sie nicht von selbst zu löschen
  $effect(() => {
    if (kartei.karten.length) untrack(() => void sicherung.dauerhaftAnfordern())
  })

  // Stockfish rechnet immer die Stellung auf dem Brett, im Training macht sie Pause
  $effect(() => {
    if (trainingLaeuft) engine.pausieren()
    else void engine.analysiere(fen)
  })
  let speicherMeldung = $state<string | null>(null)

  // Erster Halbzug der Zugliste. Nach einer Vorgabe aus der Analyse beginnt die
  // Partie nicht bei Zug 1, darum wird er aus der FEN zurückgerechnet.
  const startHalbzug = $derived.by(() => {
    const [, amZug, , , , zugzahl] = fen.split(' ')
    return (Number(zugzahl) - 1) * 2 + (amZug === 'b' ? 1 : 0) - verlauf.length
  })

  // Ab der Grundstellung zeigt die Zugliste auch die gemerkten Züge nach der Stellung
  // Im Training nie, sonst stünde dort womöglich schon die Lösung
  const angezeigt = $derived(!trainingLaeuft && startHalbzug === 0 && linie.length > verlauf.length ? linie : verlauf)

  // Züge paarweise für die Zugliste, jeweils mit ihrem Halbzug ab Listenbeginn
  const zugpaare = $derived.by(() => {
    const start = startHalbzug
    // Beginnt Schwarz, bleibt der erste weiße Platz leer
    const versatz = start % 2 === 1 ? 1 : 0
    const zuege: ({ san: string; i: number } | undefined)[] = [
      ...(versatz ? [undefined] : []),
      ...angezeigt.map((san, i) => ({ san, i })),
    ]
    const ersteNummer = Math.floor(start / 2) + 1
    return Array.from({ length: Math.ceil(zuege.length / 2) }, (_, i) => ({
      nummer: ersteNummer + i,
      weiss: zuege[2 * i],
      schwarz: zuege[2 * i + 1],
    }))
  })

  /** Springt in der Zugliste zu einem Halbzug, die gemerkte Linie bleibt erhalten */
  function springeZu(i: number) {
    if (trainingLaeuft || startHalbzug !== 0) return
    brett?.setzeLinie(angezeigt.slice(0, i + 1))
  }

  /**
   * Alle Fortsetzungen in der Stellung auf dem Brett: der nächste Zug der gemerkten
   * Linie und die Züge aus dem Repertoire. Im Repertoire-Reiter zählt nur die dort
   * gezeigte Farbe, sonst beide.
   */
  function fortsetzungen(): Fortsetzung[] {
    const liste: Fortsetzung[] = []
    // Zugnummer aus der FEN, damit sie auch nach einer gesetzten Stellung stimmt
    const halbzug = startHalbzug + verlauf.length
    const nummer = Math.floor(halbzug / 2) + 1
    const dazu = (san: string, quelle: string) => {
      const da = liste.find((f) => f.san === san)
      if (da) da.quellen.push(quelle)
      else liste.push({ san, text: `${nummer}${halbzug % 2 === 0 ? '.' : '...'} ${san}`, quellen: [quelle] })
    }
    // Gemerkte Linie, Klau-Vorschau und Repertoire gelten nur ab der Grundstellung
    if (startHalbzug === 0) {
      const gemerkt = brett?.gemerkterZug()
      if (gemerkt) dazu(gemerkt, t('gemerkte Linie', 'remembered line'))
      // Eine offene Klau-Vorschau zählt wie ein Repertoire
      if (diebVorschau.name) diebVorschau.folgezuege(verlauf).forEach((san) => dazu(san, t(`von ${diebVorschau.name}`, `from ${diebVorschau.name}`)))
      if (reiter === 'repertoire') {
        const knoten = findeKnoten(baueBaum(bibliothek.aktivKarten, repertoireFarbe), verlauf)
        knoten?.kinder.forEach((k) => dazu(k.san, bibliothek.aktiv ? nameAnzeige(bibliothek.aktiv.name) : 'Repertoire'))
      } else {
        for (const f of ['white', 'black'] as Farbe[]) {
          const knoten = findeKnoten(baueBaum(kartei.karten, f), verlauf)
          knoten?.kinder.forEach((k) => dazu(k.san, t(`Repertoire ${farbeText(f)}`, `${farbeText(f)} repertoire`)))
        }
      }
    }
    // Im Explorer-Reiter kommen dessen Züge dazu, die häufigsten zuerst
    if (reiter === 'explorer') {
      explorerZuege.forEach((z) => dazu(z.san, `Explorer ${Math.round(z.anteil)} %`))
    }
    return liste
  }

  /** Ab so vielen Fortsetzungen fragt der Explorer-Reiter nicht mehr, sondern spielt den häufigsten Zug */
  const EXPLORER_OHNE_AUSWAHL = 4

  /**
   * Einen Zug vor: bei einer Fortsetzung direkt, bei mehreren mit Auswahlfenster.
   * Im Explorer-Reiter mit vielen Fortsetzungen geht es ohne Fenster weiter: mit
   * dem Zug der gemerkten Linie, sonst mit dem meistgespielten Zug.
   */
  function vor() {
    if (trainingLaeuft) return
    const liste = fortsetzungen()
    if (reiter === 'explorer' && liste.length >= EXPLORER_OHNE_AUSWAHL) {
      const san = brett?.gemerkterZug() ?? explorerZuege[0]?.san
      if (san) brett?.spieleZug(san)
    } else if (liste.length === 1) brett?.spieleZug(liste[0].san)
    else if (liste.length > 1) zugwahl = liste
  }

  function zugGewaehlt(san: string) {
    zugwahl = null
    brett?.spieleZug(san)
  }

  /**
   * Im Repertoire-Reiter: zur vorigen oder nächsten Variante wechseln. Gesucht wird
   * von der Stellung aufwärts die nächste Abzweigung im Baum, dort kommt der
   * Nachbarzug dran. Gibt zurück, ob es eine Variante gab.
   */
  function variante(richtung: 1 | -1): boolean {
    if (reiter !== 'repertoire' || startHalbzug !== 0) return false
    // Ist die Klau-Vorschau offen, gilt ihr Baum, sonst das eigene Repertoire
    const baum = diebVorschau.name ? null : baueBaum(bibliothek.aktivKarten, repertoireFarbe)
    const folgezuege = (vorher: string[]) =>
      baum ? (findeKnoten(baum, vorher)?.kinder.map((k) => k.san) ?? []) : diebVorschau.folgezuege(vorher)
    for (let d = verlauf.length; d >= 1; d--) {
      const vorher = verlauf.slice(0, d - 1)
      const geschwister = folgezuege(vorher)
      const i = geschwister.indexOf(verlauf[d - 1])
      if (i < 0 || geschwister.length < 2) continue
      brett?.setzeLinie([...vorher, geschwister[(i + richtung + geschwister.length) % geschwister.length]])
      return true
    }
    return false
  }

  /** Pfeiltasten auf der ganzen Seite, außer beim Tippen in ein Feld */
  /** Schwesterprojekt: Stärken und Schwächen aus allen Partien, mit Trainingsplan */
  const SCHLAGKRAFT = 'https://sadtheory.github.io/schlagkraft/'

  /** offene Seite unter Rechtliches, gesteuert über die Adresse (#datenschutz, #lizenzen) */
  let rechtsBereich = $state<RechtsBereich | null>(bereichAusAdresse())

  function bereichAusAdresse(): RechtsBereich | null {
    const teil = location.hash.slice(1) as RechtsBereich
    return RECHTS_BEREICHE.includes(teil) ? teil : null
  }

  function rechtlichesSchliessen() {
    // Adresse ohne Anker, damit "Zurück" im Browser nicht wieder hineinführt
    history.replaceState(null, '', location.pathname + location.search)
    rechtsBereich = null
  }

  function taste(e: KeyboardEvent) {
    if (zugwahl || rechtsBereich || e.ctrlKey || e.altKey || e.metaKey) return
    const ziel = e.target as HTMLElement | null
    const feld = ziel?.closest('input, textarea, select, [contenteditable="true"]')
    // Im Namensfeld der Klau-Ansicht steuern die Pfeile trotzdem das Brett
    const namensfeld = !!feld?.matches('.dieb input[type="text"]') && e.key.startsWith('Arrow')
    if (feld && !namensfeld) return
    // Im Training entscheidet die Trainingsansicht, was die Pfeile tun
    if (trainingLaeuft) {
      if (training?.taste(e.key)) e.preventDefault()
      return
    }
    if (e.key === 'ArrowLeft') brett?.zurueck()
    else if (e.key === 'ArrowRight') vor()
    else if (e.key === 'Home') brett?.zumAnfang()
    else if (e.key === 'End') brett?.zumEnde()
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const richtung = e.key === 'ArrowDown' ? 1 : -1
      // Im Reiter Partien: zum vorigen oder nächsten Eintrag der Auswertung
      const analyse = partienGegen === 'theorie' ? theorieAnalyse : repertoireAbgleich
      const bewirkt = reiter === 'analyse' ? (analyse?.blaettern(richtung) ?? false) : variante(richtung)
      // Sonst bleibt die Taste beim normalen Scrollen
      if (!bewirkt) return
    } else return
    e.preventDefault()
  }

  // Ein offenes Auswahlfenster passt nach einer Änderung nicht mehr
  $effect(() => {
    void verlauf
    void trainingLaeuft
    zugwahl = null
  })

  // Eine Stellung aus der Analyse auf das Brett legen, der Explorer folgt mit
  function zeigeStellung(neu: Vorgabe) {
    vorgabe = neu
    fen = neu.fen
  }

  // Die gespielte Linie als Lernkarten für die gewählte Farbe speichern
  async function linieSpeichern(farbe: Farbe) {
    const ziel = await bibliothek.standard(farbe)
    const { neu, vorhanden } = await bibliothek.linienAufnehmen(ziel.id, kartenAusLinie(verlauf, farbe))
    eigeneAnleitung = false
    speicherMeldung =
      neu === 0 && vorhanden === 0
        ? t(`In dieser Linie hat ${farbeText(farbe)} noch keinen Zug gespielt.`, `${farbeText(farbe)} has not made a move in this line yet.`)
        : t(
            `${neu} neue Karte${neu === 1 ? '' : 'n'} in „${ziel.name}“ gespeichert` +
              (vorhanden ? `, ${vorhanden} Stellung${vorhanden === 1 ? ' war' : 'en waren'} schon in deiner Kartei.` : '.'),
            `${neu} new card${neu === 1 ? '' : 's'} saved in “${nameAnzeige(ziel.name)}”` +
              (vorhanden ? `, ${vorhanden} position${vorhanden === 1 ? ' was' : 's were'} already in your cards.` : '.'),
          )
  }

  /** Speichern geht nur mit einer Linie ab der Grundstellung */
  const kannSpeichern = $derived(verlauf.length > 0 && startHalbzug === 0)

  // ----- Einstieg am Handy, solange es noch keine Karten gibt -----
  const EINSTIEG_SCHLUESSEL = 'zugkraft-einstieg-zu'
  let einstiegZu = $state(leseEinstiegZu())
  function leseEinstiegZu(): boolean {
    try {
      return localStorage.getItem(EINSTIEG_SCHLUESSEL) === '1'
    } catch {
      return false
    }
  }
  function einstiegSchliessen() {
    einstiegZu = true
    try {
      localStorage.setItem(EINSTIEG_SCHLUESSEL, '1')
    } catch {
      // ohne localStorage bleibt der Kasten bis zum Neuladen zu
    }
  }
  const einstiegZeigen = $derived(kartei.geladen && !kartei.karten.length && !trainingLaeuft && !einstiegZu)

  /** Geladen, aber noch keine einzige Karte: Dann blendet Zugkraft alles aus, was erst später gebraucht wird */
  const ohneKarten = $derived(kartei.geladen && !kartei.karten.length)

  /** Am Handy liegt das Brett sonst womöglich außerhalb des Bildes */
  function zumBrett() {
    document.querySelector('.brettstapel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  /** Nach „Eigene Züge eingeben“ führt die Leiste unter dem Brett Schritt für Schritt */
  let eigeneAnleitung = $state(false)
  async function eigeneZuege() {
    reiter = 'training'
    einstiegZu = true
    brett?.neu()
    eigeneAnleitung = true
    await tick()
    zumBrett()
  }
  const lernText = $derived(
    eigeneAnleitung
      ? kannSpeichern
        ? t('Linie fertig? Dann wähle, welche Farbe du spielst:', 'Line complete? Then choose which color you play:')
        : t('Spiel auf dem Brett die Züge deiner Eröffnung, auch die des Gegners.', 'Play the moves of your opening on the board, including your opponent’s.')
      : kannSpeichern
        ? t('Diese Linie lernen:', 'Learn this line:')
        : t('Spiele Züge, dann lerne sie:', 'Play moves, then learn them:'),
  )

  /** Direkt zum Import einer Lichess-Studie */
  function zumStudienImport() {
    reiter = 'repertoire'
    void editor?.importZeigen()
  }

  // Wer sich aus dem Import heraus angemeldet hat, landet danach wieder dort
  $effect(() => {
    if (anmeldung.benutzer && editor && importNachAnmeldung()) untrack(zumStudienImport)
  })

  /** Legt das Beispiel-Repertoire an und startet sofort die erste Runde */
  async function beispielLaden() {
    reiter = 'training'
    await beispielAnlegen()
    await tick()
    void training?.starten()
    await tick()
    zumBrett()
  }

  // Meldung verschwindet, sobald sich die Linie ändert
  $effect(() => {
    void verlauf
    speicherMeldung = null
  })

  tabsVerbinden()
  void anmeldung.starten()
  void kartei.laden()
  void bibliothek.laden()
</script>

<svelte:window onkeydown={taste} onhashchange={() => (rechtsBereich = bereichAusAdresse())} />

{#if zugwahl}
  <Zugwahl zuege={zugwahl} waehlen={zugGewaehlt} schliessen={() => (zugwahl = null)} />
{/if}

{#snippet farbwahl()}
  <div class="farbwahl" role="group" aria-label={t('Farbwelt', 'Color theme')}>
    {#each FARBWELTEN as f (f.id)}
      <button type="button" aria-pressed={farbwelt.aktuell === f.id} aria-label={t(f.de, f.en)} title={t(f.de, f.en)} onclick={() => farbwelt.setzen(f.id)}>
        <span style:background="linear-gradient(135deg, {f.grund} 50%, {f.akzent} 50%)"></span>
      </button>
    {/each}
  </div>
{/snippet}

<div class="app" class:engine-an={engine.an}>
  <header class="kopf">
    <div class="marke">
      <span class="logo" aria-hidden="true">♞</span>
      <div>
        <div class="name">Zugkraft</div>
        <div class="unterzeile">{t('Eröffnungstraining mit Lichess', 'Opening training with Lichess')}</div>
      </div>
    </div>
    <div class="konto">
      <!-- Am Handy ist hier kein Platz, dort steht die Farbwahl in der Fußzeile -->
      <span class="farbwahl-oben">{@render farbwahl()}</span>
      <!-- Sprachwahl: Deutsch bleibt Standard, die Wahl merkt sich der Browser -->
      <div class="sprachwahl" role="group" aria-label={t('Sprache', 'Language')}>
        <button type="button" lang="de" aria-pressed={sprache.aktuell === 'de'} title="Deutsch" onclick={() => sprache.setzen('de')}>DE</button>
        <button type="button" lang="en" aria-pressed={sprache.aktuell === 'en'} title="English" onclick={() => sprache.setzen('en')}>EN</button>
      </div>
      {#if anmeldung.benutzer}
        <span class="chip"><span class="punkt"></span>{anmeldung.benutzer}</span>
        <button type="button" onclick={() => anmeldung.abmelden()}>{t('Abmelden', 'Sign out')}</button>
      {:else}
        <!-- Auf dem Handy reicht der Platz nur für das kurze Wort, der volle Name bleibt für Screenreader -->
        <button type="button" class="primaer anmelden" aria-label={t('Mit Lichess anmelden', 'Sign in with Lichess')} onclick={() => anmeldung.anmelden()}>
          <span class="voll">{t('Mit Lichess anmelden', 'Sign in with Lichess')}</span><span class="kurz">{t('Anmelden', 'Sign in')}</span>
        </button>
      {/if}
    </div>
  </header>

  {#if anmeldung.fehler}
    <p class="banner">{anmeldung.fehler}</p>
  {/if}
  {#if ALTE_SEITE && !trainingLaeuft}<Umzug />{/if}

  <main class="buehne" class:trainiert={trainingLaeuft}>
    <aside class="links">
      <section class="karte">
        <h2>{t('Züge', 'Moves')}</h2>
        {#if zugpaare.length}
          <ol class="zugliste">
            {#each zugpaare as paar (paar.nummer)}
              <li>
                <span class="nr">{paar.nummer}.</span>
                {#each [paar.weiss, paar.schwarz] as z, j (j)}
                  {#if z}
                    <button
                      type="button"
                      class="zug"
                      class:aktiv={z.i === verlauf.length - 1}
                      class:zukunft={z.i >= verlauf.length}
                      disabled={trainingLaeuft || startHalbzug !== 0}
                      onclick={() => springeZu(z.i)}>{z.san}</button
                    >
                  {:else}
                    <span class="zug leer">{j === 0 ? '…' : ''}</span>
                  {/if}
                {/each}
              </li>
            {/each}
          </ol>
        {:else}
          <p class="leise">{t('Hier stehen die Züge, die du auf dem Brett spielst. Im Reiter „Explorer“ siehst du, was andere in der Stellung spielen.', 'The moves you play on the board appear here. The “Explorer” tab shows what others play in the position.')}</p>
        {/if}
        {#if !ohneKarten || zugpaare.length}<p class="tastenhilfe">
          {t('← → Zug zurück und vor · Pos1 und Ende springen', '← → move back and forward · Home and End jump')}{#if reiter === 'repertoire'}{t(' · ↑ ↓ Variante wechseln', ' · ↑ ↓ switch variation')}{:else if reiter === 'analyse'}{t(' · ↑ ↓ nächster Eintrag', ' · ↑ ↓ next entry')}{/if}
        </p>{/if}
      </section>

      {#if !ohneKarten || diebVorschau.wurzel}
      <section class="karte eroeffnungen">
        <div class="kopfzeile">
          <h2>{diebVorschau.wurzel ? t(`Eröffnungen von ${diebVorschau.name}`, `Openings of ${diebVorschau.name}`) : t('Eröffnungen', 'Openings')}</h2>
        </div>
        {#if !diebVorschau.wurzel && bibliothek.aktiv}
          <button type="button" class="repname" title={t('Repertoire wechseln', 'Switch repertoire')} onclick={() => (reiter = 'repertoire')}>
            <span class="farbpunkt" class:schwarz={repertoireFarbe === 'black'}></span>{nameAnzeige(bibliothek.aktiv.name)}
          </button>
        {/if}
        <EroeffnungsBaum
          wurzel={eroeffnungsWurzel}
          linie={angezeigt.slice(0, startHalbzug === 0 ? verlauf.length : 0)}
          gesperrt={trainingLaeuft}
          leerText={t('Noch keine Linien in diesem Repertoire. Gespeicherte Linien erscheinen hier nach ihren Lichess-Namen geordnet.', 'No lines in this repertoire yet. Saved lines appear here, sorted by their Lichess names.')}
          waehle={(pfad) => brett?.setzeLinie(pfad, eroeffnungsFarbe)}
        />
        <p class="tastenhilfe">{t('Ein neuer Name bei Lichess beginnt ein neues Blatt. Ein Klick stellt die Linie aufs Brett und zeigt ihre Züge im Reiter „Repertoire“.', 'A new Lichess name starts a new leaf. A click puts the line on the board and shows its moves in the “Repertoire” tab.')}</p>
      </section>
      {/if}
    </aside>

    <section class="mitte">
      {#if einstiegZeigen}
        <!-- Nur am Handy: Dort steht das Training ganz unten, neue Nutzer sähen sonst nur ein Brett -->
        <section class="einstieg" aria-label={t('Erste Schritte', 'First steps')}>
          <button type="button" class="zu" onclick={einstiegSchliessen} aria-label={t('Hinweis schließen', 'Close hint')}>×</button>
          <Willkommen beispiel={beispielLaden} studie={zumStudienImport} eigene={eigeneZuege} />
        </section>
      {/if}
      {#if trainingAnzeige}
        <!-- Im Training steht der Status direkt über dem Brett, am Handy ohne Scrollen sichtbar -->
        <div class="trainingsstatus {trainingAnzeige.art}" aria-live="polite">{trainingAnzeige.status}</div>
      {/if}
      <div class="brettstapel">
        <Schachbrett
          bind:this={brett}
          {vorgabe}
          bind:linie
          beiAenderung={(neueFen, neuerVerlauf) => ((fen = neueFen), (verlauf = neuerVerlauf))}
          nachZug={(san) => trainingLaeuft && training?.zugGespielt(san)}
        />
        {#if trainingAnzeige?.banner}
          <div class="fehlerbanner" class:neu={trainingAnzeige.bannerNeu}>{trainingAnzeige.banner}</div>
        {/if}
        {#if trainingAnzeige?.weiter}
          <!-- Weiter-Karte: ein Tipp irgendwo, Enter, Leertaste oder Pfeil rechts -->
          <button type="button" class="weiterschleier" onclick={() => training?.weiter()} aria-label={t('Weiter zur nächsten Karte', 'Continue to the next card')}>
            <span class="weiterkarte">
              <span class="weitertitel">{trainingAnzeige.weiter.titel}</span>
              {#if trainingAnzeige.weiter.text}<span class="weitertext">{trainingAnzeige.weiter.text}</span>{/if}
              <span class="weiterknopf">{t('Weiter', 'Continue')}</span>
              <span class="weitertipp">{t('oder Enter · Leertaste · → · irgendwo tippen', 'or Enter · Space · → · tap anywhere')}</span>
            </span>
          </button>
        {/if}
      </div>
      <div class="werkzeuge">
        <button type="button" disabled={trainingLaeuft} onclick={() => brett?.zurueck()} title={t('Letzten Zug zurücknehmen (Pfeil links)', 'Take back the last move (left arrow)')}>↶ {t('Zurück', 'Back')}</button>
        <button type="button" disabled={trainingLaeuft} onclick={vor} title={t('Einen Zug vor, bei mehreren Fortsetzungen mit Auswahl (Pfeil rechts)', 'One move forward, with a choice if there are several (right arrow)')}>{t('Vor', 'Forward')} ↷</button>
        <button type="button" disabled={trainingLaeuft} onclick={() => brett?.neu()} title={t('Zur Grundstellung', 'To the starting position')}>⟲ {t('Grundstellung', 'Start')}</button>
        <button type="button" onclick={() => brett?.drehen()} title={t('Brett drehen', 'Flip board')}>⇅ {t('Drehen', 'Flip')}</button>
        <span class="regler-platz"><EngineRegler /></span>
      </div>
      <!-- Der Platz bleibt immer frei, damit das Brett beim ersten Zug nicht springt -->
      <div class="lernplatz">
        {#if !trainingLaeuft && reiter !== 'repertoire'}
          <section class="lernleiste" class:gefuehrt={eigeneAnleitung} aria-label={t('Linie lernen', 'Learn line')}>
            <span class="lerntext" class:meldung={!!speicherMeldung} aria-live="polite">
              {speicherMeldung ?? lernText}
            </span>
            <button type="button" disabled={!kannSpeichern} onclick={() => linieSpeichern('white')} title={t('Jeder weiße Zug dieser Linie wird eine Lernkarte', 'Each White move of this line becomes a card')}>{t('als Weiß', 'as White')}</button>
            <button type="button" disabled={!kannSpeichern} onclick={() => linieSpeichern('black')} title={t('Jeder schwarze Zug dieser Linie wird eine Lernkarte', 'Each Black move of this line becomes a card')}>{t('als Schwarz', 'as Black')}</button>
          </section>
        {/if}
      </div>
      <EngineAnzeige {brett} gesperrt={trainingLaeuft} />
    </section>

    <aside class="rechts">
      <nav class="reiter" aria-label={t('Ansicht wählen', 'Choose view')}>
        <button type="button" class:aktiv={reiter === 'training'} onclick={() => (reiter = 'training')}>
          Training
          <!-- Blau die fälligen Wiederholungen, grün die neuen Karten für heute -->
          {#if kartei.plan.wiederholungen.length}<span class="zahl" title={t(`${kartei.plan.wiederholungen.length} zum Wiederholen`, `${kartei.plan.wiederholungen.length} to review`)}>{kartei.plan.wiederholungen.length}</span>{/if}
          {#if kartei.plan.neue.length}<span class="zahl neu" title={t(`${kartei.plan.neue.length} neu heute`, `${kartei.plan.neue.length} new today`)}>+{kartei.plan.neue.length}</span>{/if}
        </button>
        <button type="button" class:aktiv={reiter === 'repertoire'} onclick={() => (reiter = 'repertoire')}>Repertoire</button>
        <button type="button" class:aktiv={reiter === 'analyse'} onclick={() => (reiter = 'analyse')} title={anmeldung.benutzer ? undefined : t('Braucht eine Anmeldung bei Lichess', 'Needs a Lichess sign-in')}>
          {t('Partien', 'Games')}
          {#if !anmeldung.benutzer}
            <svg class="schloss" viewBox="0 0 16 16" aria-label={t('braucht Lichess-Anmeldung', 'needs Lichess sign-in')} role="img"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h.5Zm1.5 0h4V5a2 2 0 0 0-4 0v2Z" fill="currentColor" /></svg>
          {/if}
        </button>
        <button type="button" class:aktiv={reiter === 'explorer'} onclick={() => (reiter = 'explorer')}>Explorer</button>
      </nav>
      <div class="inhalt">
        <!-- Alle bleiben eingehängt, damit eine laufende Auswertung beim Wechseln nicht abbricht -->
        <div hidden={reiter !== 'training'}>
          <Training bind:this={training} bind:laeuft={trainingLaeuft} bind:anzeige={trainingAnzeige} {brett} aktiv={reiter === 'training'} {beispielLaden} {eigeneZuege} {zumStudienImport} begruessungOben={einstiegZeigen} />
        </div>
        <div hidden={reiter !== 'repertoire'}>
          <RepertoireEditor bind:this={editor} {brett} {verlauf} vomStart={startHalbzug === 0} />
        </div>
        <div hidden={reiter !== 'analyse'}>
          <div class="partien-wahl" role="group" aria-label={t('Partien vergleichen mit', 'Compare games with')}>
            <button type="button" class:aktiv={partienGegen === 'repertoire'} onclick={() => (partienGegen = 'repertoire')}>{t('Mein Repertoire', 'My repertoire')}</button>
            <button type="button" class:aktiv={partienGegen === 'theorie'} onclick={() => (partienGegen = 'theorie')}>{t('Meistertheorie', 'Master theory')}</button>
          </div>
          <p class="schwester">
            {t('Mehr als die Eröffnung?', 'More than the opening?')}
            <a href={SCHLAGKRAFT} target="_blank" rel="noopener">Schlagkraft ↗</a>
            {t('findet deine Stärken und Schwächen und macht daraus einen Trainingsplan.', 'finds your strengths and weaknesses and turns them into a training plan.')}
          </p>
          <div hidden={partienGegen !== 'repertoire'}>
            <RepertoireAbgleich
              bind:this={repertoireAbgleich}
              {brett}
              zumRepertoire={(farbe) => {
                // Passt die Farbe nicht zum offenen Repertoire, öffnet sich eins der richtigen Farbe
                const passend = bibliothek.repertoires.find((r) => r.farbe === farbe)
                if (farbe && bibliothek.aktiv?.farbe !== farbe && passend) bibliothek.waehlen(passend.id)
                reiter = 'repertoire'
              }}
            />
          </div>
          <div hidden={partienGegen !== 'theorie'}><TheorieAnalyse bind:this={theorieAnalyse} {zeigeStellung} {brett} /></div>
        </div>
        <div hidden={reiter !== 'explorer'}><Explorer {fen} zugSpielen={(san) => brett?.spieleZug(san)} gesperrt={trainingLaeuft} bind:zuege={explorerZuege} /></div>
      </div>
    </aside>
  </main>

  <footer class="fuss">
    <span class="farbwahl-unten">{t('Farben', 'Colors')} {@render farbwahl()}</span>
    <a href={SCHLAGKRAFT} target="_blank" rel="noopener" title={t('Trainingsplan aus deinen Partien', 'Training plan from your games')}>Schlagkraft ↗</a>
    <a href="#datenschutz">{t('Datenschutz', 'Privacy')}</a>
    <a href="#lizenzen">{t('Lizenzen', 'Licenses')}</a>
    {#if installation.moeglich}
      <button type="button" class="link installieren" onclick={() => void installation.installieren()}>{t('Als App installieren', 'Install as app')}</button>
    {/if}
  </footer>
</div>

{#if rechtsBereich}
  <Rechtliches bereich={rechtsBereich} schliessen={rechtlichesSchliessen} />
{/if}

<style>
  /* Mit Stockfish wird das Brett kleiner, damit die ganze Analyse ohne Scrollen sichtbar bleibt */
  .app.engine-an {
    --platz-unten: 22rem;
  }
  .app {
    --kopfhoehe: 4rem;
    /* Platz unter dem Brett für Werkzeuge, mit Stockfish zusätzlich für die Analyse */
    --platz-unten: 12rem;
    /* Brettgröße: so groß wie die Höhe erlaubt, aber nicht breiter als nötig */
    --brett: min(calc(100vh - var(--kopfhoehe) - var(--platz-unten)), 760px, 50vw);
    min-height: 100vh;
  }

  /* ---------- Kopfzeile ---------- */
  .kopf {
    height: var(--kopfhoehe);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 1.5rem;
    border-bottom: 1px solid var(--rand);
    background: color-mix(in srgb, var(--grund) 78%, transparent);
    backdrop-filter: blur(10px);
    position: sticky;
    top: 0;
    z-index: 10;
  }
  .marke {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .logo {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border-radius: 10px;
    font-size: 1.5rem;
    background: linear-gradient(145deg, var(--akzent-hell), var(--akzent));
    color: var(--auf-akzent);
  }
  .name {
    font-weight: 700;
    font-size: 1.1rem;
    letter-spacing: 0.02em;
  }
  .unterzeile {
    font-size: var(--schrift-klein);
    color: var(--text-leise);
  }
  .konto {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .anmelden {
    white-space: nowrap;
  }
  .anmelden .kurz {
    display: none;
  }
  .sprachwahl {
    display: inline-flex;
    border: 1px solid var(--rand);
    border-radius: 999px;
    overflow: hidden;
  }
  .sprachwahl button {
    border: 0;
    border-radius: 0;
    background: transparent;
    padding: 0.3rem 0.6rem;
    font-size: var(--schrift-neben);
    font-weight: 600;
    color: var(--text-leise);
    min-height: 0;
  }
  .sprachwahl button[aria-pressed='true'] {
    background: var(--flaeche-hoch);
    color: inherit;
  }
  .farbwahl {
    display: inline-flex;
    gap: 0.1rem;
  }
  .farbwahl button {
    display: grid;
    place-items: center;
    width: 2.1rem;
    height: 2.1rem;
    padding: 0;
    border: 2px solid transparent;
    border-radius: 50%;
    background: none;
  }
  .farbwahl button span {
    width: 1.3rem;
    height: 1.3rem;
    border: 1px solid var(--rand-hell);
    border-radius: 50%;
  }
  .farbwahl button[aria-pressed='true'] {
    border-color: var(--akzent);
  }
  .farbwahl-unten {
    display: none;
    align-items: center;
    gap: 0.4rem;
    color: var(--text-leise);
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.3rem 0.8rem;
    border-radius: 999px;
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    font-weight: 500;
  }
  .punkt {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--gut);
    box-shadow: 0 0 8px var(--gut);
  }
  .banner {
    margin: 0;
    padding: 0.6rem 1.5rem;
    background: var(--schlecht-flaeche);
    color: var(--schlecht);
    border-bottom: 1px solid color-mix(in srgb, var(--schlecht) 30%, transparent);
  }

  /* ---------- Bühne: Brett genau in der Mitte ---------- */
  .buehne {
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--brett) minmax(0, 1fr);
    gap: 2rem;
    padding: 2rem 1.5rem;
    align-items: start;
  }
  .mitte {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .trainingsstatus {
    padding: 0.55rem 0.9rem;
    border-radius: var(--radius-klein);
    border: 1px solid var(--rand);
    background: var(--flaeche);
    color: var(--text-leise);
    font-weight: 600;
    margin-bottom: -0.4rem;
  }
  .trainingsstatus.gut {
    background: var(--gut-flaeche);
    border-color: color-mix(in srgb, var(--gut) 35%, transparent);
    color: var(--gut);
  }
  .trainingsstatus.schlecht {
    background: var(--schlecht-flaeche);
    border-color: color-mix(in srgb, var(--schlecht) 35%, transparent);
    color: var(--schlecht);
  }
  .brettstapel {
    position: relative;
  }
  /* Fehlerhinweis oben auf dem Brett, das Brett darunter bleibt bedienbar */
  .fehlerbanner {
    position: absolute;
    top: 0.6rem;
    left: 50%;
    transform: translateX(-50%);
    z-index: 5;
    pointer-events: none;
    padding: 0.45rem 0.9rem;
    border-radius: 999px;
    background: rgba(40, 14, 16, 0.92);
    border: 1px solid rgba(248, 113, 113, 0.6);
    color: #fecaca;
    font-weight: 600;
    white-space: nowrap;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.4);
  }
  /* Ein neuer Zug ist kein Fehler: grün statt rot */
  .fehlerbanner.neu {
    background: rgba(12, 36, 22, 0.92);
    border-color: rgba(74, 222, 128, 0.6);
    color: #bbf7d0;
  }
  .weiterschleier {
    position: absolute;
    inset: 0;
    z-index: 6;
    display: grid;
    place-items: center;
    padding: 8%;
    border: none;
    border-radius: 0;
    background: rgba(10, 12, 16, 0.4);
    cursor: pointer;
  }
  .weiterschleier:hover:not(:disabled) {
    background: rgba(10, 12, 16, 0.45);
  }
  .weiterkarte {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    width: min(100%, 26rem);
    padding: 1.1rem 1.2rem;
    border-radius: var(--radius);
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    box-shadow: 0 14px 44px rgba(0, 0, 0, 0.5);
    text-align: left;
    color: var(--text);
  }
  .weitertitel {
    font-size: 1.15rem;
    font-weight: 700;
    color: var(--gut);
  }
  .weitertext {
    font-size: var(--schrift-text);
    line-height: 1.45;
    color: var(--text-leise);
    max-height: 40vh;
    overflow-y: auto;
  }
  .weiterknopf {
    padding: 0.7rem;
    border-radius: var(--radius-klein);
    background: var(--akzent);
    color: var(--auf-akzent);
    font-weight: 700;
    text-align: center;
  }
  .weitertipp {
    font-size: var(--schrift-klein);
    color: var(--text-sehr-leise);
    text-align: center;
  }
  .werkzeuge {
    font-size: var(--schrift-text);
    display: flex;
    justify-content: center;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .regler-platz {
    display: inline-flex;
    margin-left: 0.3rem;
    padding-left: 0.7rem;
    border-left: 1px solid var(--rand);
  }
  .werkzeuge button {
    padding-inline: 0.4rem;
    background: transparent;
    border-color: transparent;
    color: var(--text-leise);
  }
  .werkzeuge button:hover {
    color: var(--text);
  }

  .links {
    justify-self: end;
    width: min(100%, 18rem);
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .kopfzeile {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .repname {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    width: 100%;
    margin: 0.1rem 0 0.5rem;
    padding: 0.25rem 0.5rem;
    font: inherit;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 6px;
    text-align: left;
    cursor: pointer;
  }
  .repname:hover {
    color: var(--text);
  }
  .farbpunkt {
    width: 0.6rem;
    height: 0.6rem;
    border-radius: 50%;
    background: #e7e9ef;
    border: 1px solid #888;
    flex: none;
  }
  .farbpunkt.schwarz {
    background: #0a0c10;
  }
  .rechts {
    justify-self: start;
    width: min(100%, 34rem);
    position: sticky;
    top: calc(var(--kopfhoehe) + 2rem);
    max-height: calc(100vh - var(--kopfhoehe) - 4rem);
    display: flex;
    flex-direction: column;
    background: var(--flaeche);
    border: 1px solid var(--rand);
    border-radius: var(--radius);
    overflow: hidden;
  }

  /* ---------- Karten und Reiter ---------- */
  .karte {
    background: var(--flaeche);
    border: 1px solid var(--rand);
    border-radius: var(--radius);
    padding: 1rem 1.1rem;
  }
  h2 {
    margin: 0 0 0.6rem;
    font-size: var(--schrift-klein);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
  }
  .leise {
    color: var(--text-leise);
    font-size: var(--schrift-text);
    margin: 0;
  }
  .zugliste {
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: 60vh;
    overflow-y: auto;
    font-variant-numeric: tabular-nums;
  }
  .zugliste li {
    display: grid;
    grid-template-columns: 2.2rem 1fr 1fr;
    padding: 0.15rem 0.3rem;
    border-radius: 6px;
  }
  .zugliste li:nth-child(odd) {
    background: color-mix(in srgb, var(--text) 3%, transparent);
  }
  .nr {
    color: var(--text-sehr-leise);
  }
  .zug {
    font: inherit;
    font-weight: 500;
    text-align: left;
    color: var(--text);
    background: none;
    border: none;
    border-radius: 4px;
    padding: 0 0.3rem;
  }
  button.zug:hover:not(:disabled) {
    background: var(--flaeche-hover);
  }
  button.zug:disabled {
    cursor: default;
    opacity: 1;
  }
  .zug.aktiv {
    background: var(--akzent);
    color: var(--auf-akzent);
  }
  .zug.zukunft {
    color: var(--text-sehr-leise);
  }
  .zug.leer {
    color: var(--text-sehr-leise);
  }
  .tastenhilfe {
    margin: 0.7rem 0 0;
    font-size: var(--schrift-klein);
    color: var(--text-sehr-leise);
  }

  .reiter {
    display: flex;
    gap: 0.25rem;
    padding: 0.5rem;
    border-bottom: 1px solid var(--rand);
    background: color-mix(in srgb, var(--grund) 45%, transparent);
  }
  .reiter button {
    flex: 1 1 auto;
    min-width: 0;
    padding-inline: 0.5rem;
    white-space: nowrap;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border-color: transparent;
    color: var(--text-leise);
    font-weight: 500;
  }
  .zahl {
    display: inline-block;
    min-width: 1.3rem;
    margin-left: 0.35rem;
    padding: 0 0.35rem;
    border-radius: 999px;
    background: var(--akzent);
    color: var(--auf-akzent);
    font-size: var(--schrift-klein);
    font-weight: 700;
  }
  .zahl.neu {
    margin-left: 0.2rem;
    background: var(--gut);
  }
  .schloss {
    width: 0.8rem;
    height: 0.8rem;
    margin-left: 0.3rem;
    opacity: 0.7;
  }

  /* ---------- Linie lernen, direkt unter dem Brett ---------- */
  .lernplatz {
    min-height: 3.2rem;
  }
  .lernleiste {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    background: var(--flaeche);
  }
  .lerntext {
    flex: 1;
    min-width: 0;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .lernleiste.gefuehrt {
    flex-wrap: wrap;
    border-color: var(--akzent);
  }
  .gefuehrt .lerntext {
    color: var(--text);
  }
  .lerntext.meldung {
    color: var(--gut);
  }
  .lernleiste button {
    flex: none;
    padding: 0.4rem 0.8rem;
  }
  .lernleiste button:not(:disabled) {
    border-color: var(--akzent);
    color: var(--akzent);
  }

  /* ---------- Einstieg, nur am Handy ---------- */
  .einstieg {
    display: none;
  }
  .reiter button.aktiv {
    background: var(--flaeche-hoch);
    border-color: var(--rand);
    color: var(--text);
  }
  .partien-wahl {
    display: flex;
    gap: 0.25rem;
    padding: 3px;
    margin-bottom: 1rem;
    background: var(--grund);
    border: 1px solid var(--rand);
    border-radius: 999px;
  }
  .partien-wahl button {
    flex: 1;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--text-leise);
    padding: 0.35rem 0.6rem;
  }
  .partien-wahl button.aktiv {
    background: var(--flaeche-hover);
    color: var(--text);
  }
  .inhalt {
    overflow-y: auto;
    padding: 1.1rem 1.2rem 1.4rem;
  }

  /* Fußzeile mit Datenschutz und Lizenzen */
  .schwester {
    margin: 0.6rem 0 0.9rem;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .schwester a {
    color: var(--akzent);
  }
  .fuss {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 1.25rem;
    padding: 0.75rem 1rem 1.25rem;
    font-size: var(--schrift-neben);
  }
  .fuss a {
    color: var(--text-sehr-leise);
    text-decoration: none;
  }
  .fuss a:hover {
    color: var(--text-leise);
    text-decoration: underline;
  }
  .fuss .installieren {
    background: none;
    border: none;
    padding: 0;
    min-height: 0;
    font-size: inherit;
    color: var(--akzent);
    cursor: pointer;
  }

  /* ---------- Kleinere Bildschirme ---------- */
  /* Mittlere Breite: linke Spalte schmal, rechte Spalte mindestens 24rem, Brett füllt den Rest */
  @media (max-width: 1440px) {
    .app {
      --brett: min(calc(100vh - var(--kopfhoehe) - var(--platz-unten)), calc(100vw - 15rem - 24rem - 4rem - 3rem));
    }
    .buehne {
      grid-template-columns: 15rem var(--brett) minmax(24rem, 1fr);
    }
    .links {
      width: 100%;
    }
  }

  /* Schmal: Brett links, Infospalte rechts, Züge unter dem Brett */
  @media (max-width: 1100px) {
    .app {
      --brett: min(calc(100vh - var(--kopfhoehe) - var(--platz-unten)), 58vw);
    }
    .buehne {
      grid-template-columns: var(--brett) minmax(0, 1fr);
    }
    .links {
      grid-column: 1;
      grid-row: 2;
      justify-self: stretch;
      width: auto;
    }
    .mitte {
      grid-column: 1;
      grid-row: 1;
    }
    .rechts {
      grid-column: 2;
      grid-row: 1 / span 2;
    }
  }

  @media (max-width: 900px) {
    .app {
      --brett: 100%;
    }
    /* Am Handy scrollt die Kopfzeile mit. Fest oben würde sie beim Scrollen die
       oberste Brettreihe verdecken, und ein Tipp dort träfe die Kopfzeile. */
    .kopf {
      position: static;
    }
    .buehne {
      grid-template-columns: minmax(0, 1fr);
      padding: 1rem;
    }
    .links,
    .mitte,
    .rechts {
      grid-column: 1;
      grid-row: auto;
      width: 100%;
      position: static;
      max-height: none;
    }
    /* Hier scrollt die ganze Seite. Mit "hidden" würden feste Leisten im Reiter nicht haften. */
    .rechts {
      overflow: clip;
    }
    .inhalt {
      overflow: visible;
      padding-inline: 0.9rem;
    }
    /* Die Reiter stehen direkt unter dem Brett, Züge und Eröffnungen darunter */
    .links {
      order: 1;
    }
    /* Auf dem Handy kommt das Brett zuerst */
    .mitte {
      order: -1;
      /* Auf dem Tablet soll das Brett nicht den ganzen Bildschirm füllen */
      max-width: 36rem;
      justify-self: center;
    }
    .unterzeile {
      display: none;
    }
    .farbwahl-oben {
      display: none;
    }
    .farbwahl-unten {
      display: inline-flex;
    }
    .farbwahl button {
      width: 2.75rem;
      height: 2.75rem;
    }
    .fuss {
      align-items: center;
    }
    .kopf {
      padding-inline: 1rem;
      gap: 0.5rem;
    }
    .marke {
      gap: 0.5rem;
    }
    .konto {
      gap: 0.4rem;
      min-width: 0;
    }
    .konto > button {
      padding-inline: 0.6rem;
      white-space: nowrap;
    }
    .chip {
      min-width: 0;
      display: block;
      padding-inline: 0.6rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .chip .punkt {
      display: none;
    }
    .sprachwahl {
      flex: none;
    }
    .sprachwahl button {
      padding-inline: 0.45rem;
    }
    .anmelden .voll {
      display: none;
    }
    .anmelden .kurz {
      display: inline;
    }
    .einstieg {
      display: block;
      position: relative;
      padding: 0.8rem 1rem;
      border: 1px solid var(--akzent);
      border-radius: var(--radius-klein);
      background: var(--flaeche);
      font-size: var(--schrift-text);
    }
    /* Platz für das × neben der Überschrift */
    .einstieg :global(h2) {
      margin-right: 1.5rem;
      font-size: 1.2rem;
    }
    .einstieg .zu {
      position: absolute;
      top: 0.3rem;
      right: 0.3rem;
      padding: 0.1rem 0.5rem;
      background: transparent;
      border-color: transparent;
      color: var(--text-leise);
      font-size: 1.1rem;
    }
    /* Kein leerer Platz zwischen Brett und Reitern, wenn es nichts zu lernen gibt */
    .lernplatz {
      min-height: 0;
    }
    .lernleiste {
      flex-wrap: wrap;
    }
    .lerntext {
      flex-basis: 100%;
    }
    .lernleiste button {
      flex: 1;
    }
    /* Im Training zählt am Handy nur Brett und Frage: Zugliste, Eröffnungen und die
       pausierte Engine weichen, damit Fortschritt und Hinweis ohne Scrollen sichtbar sind */
    .buehne.trainiert .links,
    .buehne.trainiert .mitte :global(.engine),
    .buehne.trainiert .werkzeuge,
    .buehne.trainiert .reiter {
      display: none;
    }
  }

  /* Schmale Handys: alle vier Reiter samt Zahl sollen ohne Abschneiden passen */
  @media (max-width: 420px) {
    /* Angemeldet stehen Name und „Abmelden“ in der Kopfzeile, dann reicht das Logo.
       Je nach Schriftart des Handys würde „Abmelden“ sonst aus dem Bild ragen. */
    .kopf:has(.chip) .marke .name {
      display: none;
    }
    .reiter {
      gap: 0;
      padding: 0.4rem 0.3rem;
    }
    .reiter button {
      padding-inline: 0.3rem;
      font-size: var(--schrift-neben);
    }
    .zahl,
    .zahl.neu {
      min-width: 0;
      margin-left: 0.15rem;
      padding-inline: 0.25rem;
    }
  }
</style>

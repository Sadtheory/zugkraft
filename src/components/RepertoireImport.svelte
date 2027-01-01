<!--
  Repertoire importieren: aus einer Lichess-Studie oder aus PGN (Datei oder Text),
  jeweils mit allen Varianten. Vor dem Übernehmen zeigt eine Vorschau, was neu ist
  und wo die PGN dem bestehenden Repertoire widerspricht.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { untrack } from 'svelte'
  import { gebiet, mehrzahl, nameAnzeige, sprache, t } from '../sprache/sprache.svelte'
  import RepertoireZiel, { zielRepertoire } from './RepertoireZiel.svelte'
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import { kapitelAnfaenge } from '../repertoire/kapitel'
  import { anmeldung } from '../lichess/anmeldung.svelte'
  import { importMerken } from '../lichess/importWunsch'
  import { kapitelAlsPgn, LichessFehler, studieAlsPgn, studienLink, studienVon, type StudienInfo } from '../lichess/api'
  import { anzahlLinien, hauptlinie, kapitelNamen, lichessNameDerHauptlinie, kartenAusPartie, lesePgn, vermuteteFarbe, type PgnPartie } from '../repertoire/pgn'
  import { ladeNamensliste, type Namensliste } from '../lernen/namensbaum'
  import { dateiAlsText } from '../speicher/textLesen'
  import type { Farbe } from '../repertoire/typen'
  import { vergleicheMitKartei } from '../repertoire/vorschau'

  interface Props {
    /** schließt den Import, etwa nach dem Übernehmen */
    schliessen: () => void
    /** holt den Anfang des Imports ins Bild */
    nachOben?: () => void
  }

  let { schliessen, nachOben }: Props = $props()

  const MAX_DATEIGROESSE = 10 * 1024 * 1024

  interface Kapitel {
    partie: PgnPartie
    name: string
    /** woher der Name kommt: aus der Datei, von Lichess nach der Hauptlinie, oder gar keiner */
    nameAus: 'datei' | 'lichess' | 'keiner'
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
  /** true, wenn die Linien aus dem Textfeld stammen und nicht aus einer Datei oder Studie */
  let eingefuegt = $state(false)
  let kapitel = $state<Kapitel[]>([])
  let uebersprungen = $state<string[]>([])
  let ergebnis = $state<string | null>(null)
  // Nach jedem Schritt (Quelle, Vorschau, Ergebnis) oben anfangen, sonst steht man mitten in der Liste
  const schritt = $derived(ergebnis ? 'fertig' : kapitel.length ? 'vorschau' : 'quelle')
  $effect(() => {
    void schritt
    untrack(() => nachOben?.())
  })
  /** kommt der Import aus einer Lichess-Studie? Nur für die Texte */
  let ausStudie = $state(false)
  /** Lichess-Namen der Stellungen, damit Karten ohne Kapitel nach Eröffnungen sortiert werden */
  let namen = $state.raw<Namensliste | undefined>(undefined)
  void ladeNamensliste().then((n) => (namen = n))

  // Eigene Studien laden, sobald man angemeldet ist und den Lichess-Weg wählt
  $effect(() => {
    if (quelle === 'lichess' && anmeldung.benutzer && studien === null) void studienLaden(anmeldung.benutzer)
  })

  /** Die Anmeldung verlässt die Seite, danach soll der Import wieder offen sein */
  function anmeldenUndZurueck() {
    importMerken()
    anmeldung.anmelden()
  }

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
          ? t('Diese Studie gibt es nicht, oder sie ist privat und gehört jemand anderem.', 'This study does not exist, or it is private and belongs to someone else.')
          : t('Diese Studie gibt es nicht, oder sie ist privat. Für deine privaten Studien melde dich oben mit Lichess an.', 'This study does not exist, or it is private. For your private studies, sign in with Lichess at the top.')
      }
      if (f.status === 429) return t('Lichess bremst gerade die Anfragen. Versuch es in einer Minute noch einmal.', 'Lichess is slowing down requests right now. Try again in a minute.')
      return t(`Lichess antwortet mit Fehler ${f.status}.`, `Lichess responded with error ${f.status}.`)
    }
    return t('Lichess ist gerade nicht erreichbar. Prüfe deine Internetverbindung.', 'Lichess is unreachable right now. Check your internet connection.')
  }

  /** Bereitet die gelesenen Partien als Kapitel für die Vorschau auf */
  async function vorbereiten(partien: PgnPartie[], vonStudie: boolean) {
    ausStudie = vonStudie
    // Für Kapitel ohne Namen braucht es die Lichess-Namen schon jetzt
    namen ??= await ladeNamensliste()
    uebersprungen = []
    const liste: Kapitel[] = []
    const namensliste = kapitelNamen(partien)
    /** wie oft ein Lichess-Name schon vergeben ist, damit gleiche Namen eine Nummer bekommen */
    const vergeben = new Map<string, number>()
    partien.forEach((partie, i) => {
      const { benannt } = namensliste[i]
      let { name } = namensliste[i]
      let nameAus: Kapitel['nameAus'] = benannt ? 'datei' : 'keiner'
      // Ohne Namen in der Datei, etwa bei "N/A" unter Weiß und Schwarz, benennt Lichess das Kapitel
      const vonLichess = !benannt && namen ? lichessNameDerHauptlinie(partie, namen) : undefined
      if (vonLichess) {
        const n = (vergeben.get(vonLichess) ?? 0) + 1
        vergeben.set(vonLichess, n)
        name = n === 1 ? vonLichess : `${vonLichess} (${n})`
        nameAus = 'lichess'
      }
      if (partie.eigeneStartstellung) {
        uebersprungen.push(t(`„${name}“ beginnt nicht in der Grundstellung.`, `“${name}” does not start from the initial position.`))
        return
      }
      if (!partie.wurzel.kinder.length) {
        uebersprungen.push(t(`„${name}“ enthält keine lesbaren Züge.`, `“${name}” contains no readable moves.`))
        return
      }
      // Ersatzname für Karten, falls die Lichess-Namensliste fehlt
      const { Opening } = partie.kopf
      const eroeffnung = Opening && Opening !== '?' ? Opening : benannt ? name : undefined
      liste.push({ partie, name, nameAus, eroeffnung, aktiv: true, farbe: vermuteteFarbe(partie) })
    })
    kapitel = liste
    if (!liste.length && !uebersprungen.length) fehler = t('In diesem Text wurden keine Züge gefunden.', 'No moves were found in this text.')
  }

  function zuruecksetzen() {
    fehler = null
    ergebnis = null
    kapitel = []
    uebersprungen = []
    eingefuegt = false
  }

  async function studieLaden(id?: string) {
    zuruecksetzen()
    const ziel = id ? { studie: id } : studienLink(link)
    if (!ziel) {
      fehler = t('Das sieht nicht nach einem Studien-Link aus. Er hat die Form lichess.org/study/… .', 'That does not look like a study link. It looks like lichess.org/study/… .')
      return
    }
    laedt = true
    try {
      const text = ziel.kapitel
        ? await kapitelAlsPgn(ziel.studie, ziel.kapitel, anmeldung.token)
        : await studieAlsPgn(ziel.studie, anmeldung.token)
      const partien = lesePgn(text)
      herkunft = partien[0]?.kopf.StudyName ?? studien?.find((s) => s.id === ziel.studie)?.name ?? t('Lichess-Studie', 'Lichess study')
      await vorbereiten(partien, true)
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
      fehler = t(`${zuGross.name} ist größer als 10 MB. Für ein Repertoire reicht meist eine kleinere Datei.`, `${zuGross.name} is larger than 10 MB. A smaller file is usually enough for a repertoire.`)
      return
    }
    // Nicht jede PGN ist UTF-8, Dateien aus ChessBase sind oft in Windows-Kodierung
    const texte = await Promise.all(dateien.map(dateiAlsText))
    herkunft = dateien.map((d) => d.name).join(', ')
    await vorbereiten(lesePgn(texte.join('\n\n')), false)
  }

  function textEinlesen() {
    zuruecksetzen()
    herkunft = t('eingefügter Text', 'pasted text')
    eingefuegt = true
    void vorbereiten(lesePgn(pgnText), false)
  }

  // Karten je Kapitel, abhängig von der gewählten Farbe
  // Jede Karte trägt den Lichess-Namen ihrer Stellung. So zerfällt auch eine Datei ohne
  // Kapitel in Eröffnungen und Varianten, und in Kapiteln wird darunter weiter sortiert.
  const proKapitel = $derived(kapitel.map((k) => kartenAusPartie(k.partie, k.farbe, k.eroeffnung, namen)))

  /** Vergleich aller gewählten Kapitel mit der Kartei */
  // Ziel-Repertoire: die Farbe der meisten gewählten Kapitel
  const zielFarbe = $derived<Farbe>(
    kapitel.filter((k) => k.aktiv && k.farbe === 'black').length > kapitel.filter((k) => k.aktiv && k.farbe === 'white').length
      ? 'black'
      : 'white',
  )
  let ziel = $state(bibliothek.aktiv?.id ?? 'neu')
  let zielName = $state('')
  /** Ordner für ein neues Repertoire, vorgeschlagen wird der Ordner der Farbe */
  let zielOrdner = $state<string | undefined>(undefined)
  /** Karten des Ziel-Repertoires: Mit ihnen wird der Import verglichen */
  const zielKarten = $derived.by(() => {
    const r = bibliothek.repertoires.find((x) => x.id === ziel)
    return r ? bibliothek.kartenVon(r) : []
  })
  const vorschau = $derived(vergleicheMitKartei(zielKarten, proKapitel.filter((_, i) => kapitel[i].aktiv)))

  const fehlerListe = $derived(kapitel.flatMap((k) => (k.aktiv ? k.partie.fehler.map((f) => `${k.name}: ${f}`) : [])))

  $effect(() => {
    zielName = herkunft && !eingefuegt ? herkunft.replace(/\.pgn$/i, '') : t('Neues Repertoire', 'New repertoire')
  })

  /**
   * Hat die Quelle Kapitel, also mindestens zwei Partien mit eigenem Namen, werden sie
   * Kapitel im Repertoire. Das gilt für Lichess-Studien und PGN-Dateien gleichermaßen.
   * Ein Kapitel beginnt mit dem Zug, in dem seine Hauptlinie sich von den anderen
   * trennt. Der gemeinsame Stamm davor, etwa 1. d4 Nf6 2. c4 g6, gehört zu keinem Kapitel.
   * Haben zwei Kapitel dieselbe Hauptlinie, bekommt nur das erste eins.
   * Ohne Kapitel ordnen allein die Lichess-Namen der Karten.
   */
  const studienKapitel = $derived.by(() => {
    const gewaehlt = kapitel.filter((k) => k.aktiv && k.nameAus !== 'keiner' && k.farbe === zielFarbe)
    if (gewaehlt.length < 2) return []
    const anfaenge = kapitelAnfaenge(gewaehlt.map((k) => hauptlinie(k.partie)))
    return gewaehlt.flatMap((k, i) => (anfaenge[i] ? [{ name: k.name, linie: anfaenge[i] }] : []))
  })
  let kapitelUebernehmen = $state(true)

  // ----- Alle Kapitel auf einmal: an oder aus, als Weiß oder als Schwarz -----
  const alleAktiv = $derived(kapitel.length > 0 && kapitel.every((k) => k.aktiv))
  const teilsAktiv = $derived(!alleAktiv && kapitel.some((k) => k.aktiv))
  /** gemeinsame Farbe der gewählten Kapitel, "gemischt" wenn sie verschieden sind */
  const alleFarbe = $derived.by(() => {
    const farben = new Set(kapitel.filter((k) => k.aktiv).map((k) => k.farbe))
    return farben.size === 1 ? [...farben][0] : 'gemischt'
  })
  /** Kapitel, dessen Name gerade bearbeitet wird */
  let bearbeitet = $state<number | null>(null)
  const vonLichess = $derived(kapitel.filter((k) => k.nameAus === 'lichess').length)

  function alleWaehlen(an: boolean) {
    for (const k of kapitel) k.aktiv = an
  }
  function alleFaerben(farbe: string) {
    if (farbe !== 'white' && farbe !== 'black') return
    for (const k of kapitel) k.farbe = farbe
  }

  async function uebernehmen() {
    fehler = null
    try {
      const id = await zielRepertoire(ziel, zielName, zielFarbe, zielOrdner)
      const alle = proKapitel.filter((_, i) => kapitel[i].aktiv).flatMap((k) => k.karten)
      const { neu } = await bibliothek.linienAufnehmen(id, alle, vorschau.neu)
      const rep = bibliothek.repertoires.find((r) => r.id === id)
      // Alle Kapitel in einem Schritt, sonst rechnet die Oberfläche nach jedem einzelnen neu
      const angelegt = kapitelUebernehmen && rep ? await bibliothek.kapitelAnlegenMehrere(id, studienKapitel) : 0
      bibliothek.waehlen(id)
      ergebnis = t(
        `${neu} ${neu === 1 ? 'neue Karte' : 'neue Karten'} in „${rep?.name ?? zielName}“ übernommen.` +
          (angelegt ? ` ${angelegt} Kapitel aus der ${ausStudie ? 'Studie' : 'PGN'} angelegt.` : ''),
        `${neu} new ${neu === 1 ? 'card' : 'cards'} added to “${nameAnzeige(rep?.name ?? zielName)}”.` +
          (angelegt ? ` ${angelegt} ${angelegt === 1 ? 'chapter' : 'chapters'} created from the ${ausStudie ? 'study' : 'PGN'}.` : ''),
      )
      kapitel = []
    } catch (f) {
      fehler = t(`Die Karten konnten nicht gespeichert werden: ${(f as Error).message}`, `The cards could not be saved: ${(f as Error).message}`)
    }
  }

  function anzahl(n: number, eins: string, mehr: string): string {
    return `${n} ${n === 1 ? eins : mehr}`
  }

  function datum(ms: number): string {
    return new Date(ms).toLocaleDateString(gebiet(), { day: 'numeric', month: 'short', year: 'numeric' })
  }
</script>

<section class="import">
  <div class="kopf">
    <h3>{t('Linien importieren', 'Import lines')}</h3>
    <button type="button" class="schliessen" onclick={schliessen} aria-label={t('Import schließen', 'Close import')}>×</button>
  </div>

  {#if ergebnis}
    <p class="meldung gut">{ergebnis}</p>
    <div class="knoepfe">
      <button type="button" class="primaer" onclick={schliessen}>{t('Zum Repertoire', 'Go to repertoire')}</button>
      <button type="button" onclick={zuruecksetzen}>{t('Noch mehr importieren', 'Import more')}</button>
    </div>
  {:else if kapitel.length}
    <!-- Vorschau -->
    <p class="leise">{t('Quelle', 'Source')}: {herkunft}. {t('Wähle die Kapitel und für jedes die Farbe, die du spielst. Mit ✎ benennst du ein Kapitel um.', 'Choose the chapters and the color you play for each. Use ✎ to rename a chapter.')}</p>
    {#if vonLichess}
      <p class="aufteilung">
        {#if sprache.aktuell === 'en'}
          {vonLichess === 1 ? 'One chapter has' : `${vonLichess} chapters have`} no name in the file. Zugkraft named
          {vonLichess === 1 ? 'it' : 'them'} after the Lichess main line.
        {:else}
          {vonLichess === 1 ? 'Ein Kapitel hat' : `${vonLichess} Kapitel haben`} in der Datei keinen Namen. Zugkraft hat
          {vonLichess === 1 ? 'es' : 'sie'} nach der Hauptlinie von Lichess benannt.
        {/if}
      </p>
    {/if}
    <div class="bilanz">
      <div><strong>{vorschau.neu.length}</strong><span>{t('neu', 'new')}</span></div>
      <div><strong>{vorschau.vorhanden}</strong><span>{t('schon da', 'already there')}</span></div>
      <div class:warn={vorschau.abweichend.length > 0}><strong>{vorschau.abweichend.length}</strong><span>{t('abweichend', 'different')}</span></div>
    </div>

    {#if vorschau.abweichend.length}
      <details class="hinweise warn">
        <summary>
          {vorschau.abweichend.length === 1
            ? t('In 1 Stellung lernst du in diesem Repertoire schon einen anderen Zug. Sie bleibt unverändert.', 'In 1 position you already learn a different move in this repertoire. It stays unchanged.')
            : t(
                `In ${vorschau.abweichend.length} Stellungen lernst du in diesem Repertoire schon einen anderen Zug. Sie bleiben unverändert.`,
                `In ${vorschau.abweichend.length} positions you already learn a different move in this repertoire. They stay unchanged.`,
              )}
        </summary>
        <ul>
          {#each vorschau.abweichend.slice(0, 8) as a, i (i)}
            <li>{t('Nach', 'After')} {a.linie || t('Grundstellung', 'starting position')}: {t('du spielst', 'you play')} {a.alt}, {t('die PGN', 'the PGN')} {a.neu}</li>
          {/each}
          {#if vorschau.abweichend.length > 8}<li>{t('und', 'and')} {vorschau.abweichend.length - 8} {t('weitere', 'more')}</li>{/if}
        </ul>
        {#if vorschau.folgekarten}
          <p>{t(`Die ${anzahl(vorschau.folgekarten, 'Karte', 'Karten')} hinter diesen Zügen übernimmt Zugkraft deshalb auch nicht.`, `So Zugkraft does not add the ${mehrzahl(vorschau.folgekarten, '', '', 'card', 'cards')} behind these moves either.`)}</p>
        {/if}
        <p>{t('Wenn du den Zug aus der PGN willst, stell ihn im Repertoire-Baum um und importiere danach noch einmal.', 'If you want the move from the PGN, change it in the repertoire tree and import again.')}</p>
      </details>
    {/if}
    {#if vorschau.mehrdeutig.length}
      <details class="hinweise">
        <summary>
          {t(
            `In ${anzahl(vorschau.mehrdeutig.length, 'Stellung', 'Stellungen')} stehen mehrere eigene Züge. Übernommen wird jeweils der erste.`,
            `${mehrzahl(vorschau.mehrdeutig.length, '', '', 'position has', 'positions have')} several own moves. The first one is taken.`,
          )}
        </summary>
        <ul>
          {#each vorschau.mehrdeutig.slice(0, 8) as m, i (i)}
            <li>{t('Nach', 'After')} {m.linie || t('Grundstellung', 'starting position')}: {m.genommen} {t('statt', 'instead of')} {m.verworfen}</li>
          {/each}
          {#if vorschau.mehrdeutig.length > 8}<li>{t('und', 'and')} {vorschau.mehrdeutig.length - 8} {t('weitere', 'more')}</li>{/if}
        </ul>
      </details>
    {/if}
    {#if fehlerListe.length || uebersprungen.length}
      <details class="hinweise">
        <summary>{t(`${anzahl(fehlerListe.length + uebersprungen.length, 'Problem', 'Probleme')} beim Lesen`, `${mehrzahl(fehlerListe.length + uebersprungen.length, '', '', 'problem', 'problems')} while reading`)}</summary>
        <ul>
          {#each [...uebersprungen, ...fehlerListe].slice(0, 8) as f, i (i)}<li>{f}</li>{/each}
        </ul>
      </details>
    {/if}

    <RepertoireZiel farbe={zielFarbe} bind:name={zielName} bind:wahl={ziel} bind:ordner={zielOrdner} />
    {#if studienKapitel.length}
      <label class="kapitelwahl">
        <input type="checkbox" bind:checked={kapitelUebernehmen} />
        {t(
          `${studienKapitel.length} Kapitel der ${ausStudie ? 'Studie' : 'PGN'} als Kapitel im Repertoire anlegen`,
          `Create the ${studienKapitel.length} ${ausStudie ? 'study' : 'PGN'} chapters as chapters in the repertoire`,
        )}
      </label>
      <p class="aufteilung">
        {kapitelUebernehmen
          ? t('Die Karten werden nach diesen Kapiteln aufgeteilt, innerhalb eines Kapitels nach den Lichess-Namen der Eröffnungen.', 'The cards are grouped by these chapters, and within a chapter by the Lichess opening names.')
          : t('Die Karten werden nach den Lichess-Namen der Eröffnungen aufgeteilt.', 'The cards are grouped by the Lichess opening names.')}
      </p>
    {:else}
      <p class="aufteilung">{t(
        `Die ${ausStudie ? 'Studie' : 'PGN'} hat keine Kapitel. Die Karten werden nach den Lichess-Namen der Eröffnungen aufgeteilt, etwa „Grünfeld Defense: Exchange Variation“.`,
        `The ${ausStudie ? 'study' : 'PGN'} has no chapters. The cards are grouped by the Lichess opening names, such as “Grünfeld Defense: Exchange Variation”.`,
      )}</p>
    {/if}
    {#if kapitel.length > 1}
      <div class="alle">
        <label class="wahl">
          <input
            type="checkbox"
            checked={alleAktiv}
            indeterminate={teilsAktiv}
            onchange={(e) => alleWaehlen(e.currentTarget.checked)}
          />
          <span>{t(`Alle ${kapitel.length} Kapitel`, `All ${kapitel.length} chapters`)}</span>
        </label>
        <select value={alleFarbe} onchange={(e) => alleFaerben(e.currentTarget.value)} aria-label={t('Farbe für alle Kapitel', 'Color for all chapters')}>
          {#if alleFarbe === 'gemischt'}<option value="gemischt">{t('gemischt', 'mixed')}</option>{/if}
          <option value="white">{t('alle als Weiß', 'all as White')}</option>
          <option value="black">{t('alle als Schwarz', 'all as Black')}</option>
        </select>
      </div>
    {/if}
    <ul class="kapitel">
      {#each kapitel as k, i (i)}
        <li class:aus={!k.aktiv}>
          {#if bearbeitet === i}
            <form
              class="umbenennen"
              onsubmit={(e) => {
                e.preventDefault()
                e.currentTarget.querySelector('input')?.blur()
              }}
            >
              <input
                type="text"
                bind:value={k.name}
                maxlength="120"
                aria-label={t(`Name für Kapitel ${i + 1}`, `Name for chapter ${i + 1}`)}
                oninput={() => (k.nameAus = 'datei')}
                onblur={() => {
                  // Ein leerer Name taugt nicht als Kapitel
                  if (!k.name.trim()) k.name = `${t('Kapitel', 'Chapter')} ${i + 1}`
                  bearbeitet = null
                }}
                {@attach (feld) => feld.select()}
              />
            </form>
          {:else}
            <span class="wahl">
              <input type="checkbox" bind:checked={k.aktiv} aria-label={k.name} />
              <span class="name" title={k.name}>{k.name}</span>
              {#if k.nameAus === 'lichess'}<span class="herkunft" title={t('Die Datei hat keinen Namen, Zugkraft hat ihn nach der Hauptlinie von Lichess genommen', 'The file has no name, Zugkraft took it from the Lichess main line')}>Lichess</span>{/if}
              <button type="button" class="stift" aria-label={t(`${k.name} umbenennen`, `Rename ${k.name}`)} title={t('Umbenennen', 'Rename')} onclick={() => (bearbeitet = i)}>✎</button>
            </span>
          {/if}
          <span class="zahlen">
            {anzahl(anzahlLinien(k.partie.wurzel), 'Linie', 'Linien')} · {anzahl(proKapitel[i].karten.length, 'Karte', 'Karten')}
          </span>
          <select bind:value={k.farbe} disabled={!k.aktiv} aria-label={t(`Farbe für ${k.name}`, `Color for ${k.name}`)}>
            <option value="white">{t('als Weiß', 'as White')}</option>
            <option value="black">{t('als Schwarz', 'as Black')}</option>
          </select>
        </li>
      {/each}
    </ul>

    <div class="knoepfe fest">
      <button type="button" class="primaer" onclick={uebernehmen} disabled={!vorschau.neu.length && !vorschau.vorhanden}>
        {vorschau.neu.length
          ? t(`${anzahl(vorschau.neu.length, 'Karte', 'Karten')} übernehmen`, `Add ${mehrzahl(vorschau.neu.length, '', '', 'card', 'cards')}`)
          : vorschau.vorhanden
            ? t('Ins Repertoire aufnehmen', 'Add to repertoire')
            : t('Nichts Neues', 'Nothing new')}
      </button>
      <button type="button" onclick={zuruecksetzen}>{t('Andere Quelle', 'Other source')}</button>
    </div>
    {#if fehler}<p class="meldung schlecht">{fehler}</p>{/if}
  {:else}
    <!-- Quelle wählen -->
    <div class="umschalter" role="group" aria-label={t('Quelle', 'Source')}>
      <button type="button" class:aktiv={quelle === 'lichess'} onclick={() => (quelle = 'lichess')}>{t('Lichess-Studie', 'Lichess study')}</button>
      <button type="button" class:aktiv={quelle === 'pgn'} onclick={() => (quelle = 'pgn')}>PGN</button>
    </div>

    {#if quelle === 'lichess'}
      <label class="feld">
        <span>{t('Link zur Studie oder zu einem Kapitel', 'Link to the study or a chapter')}</span>
        <input
          type="text"
          bind:value={link}
          placeholder="https://lichess.org/study/…"
          onkeydown={(e) => e.key === 'Enter' && studieLaden()}
        />
      </label>
      <button type="button" class="primaer breit" onclick={() => studieLaden()} disabled={laedt || !link.trim()}>
        {laedt ? t('Lade …', 'Loading …') : t('Studie laden', 'Load study')}
      </button>

      {#if anmeldung.benutzer}
        <h4>{t('Deine Studien', 'Your studies')}</h4>
        {#if studienFehler}
          <p class="leise">{studienFehler}</p>
        {:else if studienLaedt}
          <p class="leise">{t('Lade …', 'Loading …')}</p>
        {:else if !studien?.length}
          <p class="leise">{t('Auf deinem Konto gibt es keine Studien.', 'Your account has no studies.')}</p>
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
        <p class="leise">{t('Öffentliche Studien gehen ohne Anmeldung. Meldest du dich mit Lichess an, erscheinen hier alle deine Studien zum Anklicken, auch die privaten.', 'Public studies work without sign-in. If you sign in with Lichess, all your studies appear here to click, including private ones.')}</p>
        <button type="button" class="breit" onclick={anmeldenUndZurueck}>{t('Anmelden und Studien zeigen', 'Sign in and show studies')}</button>
      {/if}
    {:else}
      <button type="button" class="breit" onclick={() => dateiwahl?.click()}>{t('PGN-Datei wählen', 'Choose PGN file')}</button>
      <input bind:this={dateiwahl} type="file" accept=".pgn,application/x-chess-pgn,text/plain" multiple onchange={dateienGewaehlt} hidden />
      <label class="feld">
        <span>{t('oder PGN hier einfügen', 'or paste PGN here')}</span>
        <textarea bind:value={pgnText} rows="6" placeholder="1. e4 c5 (1... e5 2. Nf3) 2. Nf3 d6 *"></textarea>
      </label>
      <button type="button" class="primaer breit" onclick={textEinlesen} disabled={!pgnText.trim()}>{t('Einlesen', 'Read')}</button>
      <p class="leise">{t('Varianten in Klammern werden zu eigenen Linien, Kommentare in geschweiften Klammern erscheinen im Training als Erklärung.', 'Variations in parentheses become separate lines, comments in curly braces appear as explanations in training.')}</p>
    {/if}

    {#if fehler}<p class="meldung schlecht">{fehler}</p>{/if}
    {#if uebersprungen.length}
      <!-- Hier landet man nur, wenn kein Kapitel nutzbar war -->
      <p class="meldung schlecht">
        {#if sprache.aktuell === 'en'}
          {uebersprungen.length === 1 ? 'The chapter could not' : `None of the ${uebersprungen.length} chapters could`} be used as a repertoire.
          Zugkraft needs lines from the starting position, so puzzles and endgames do not work.
        {:else}
          {uebersprungen.length === 1 ? 'Das Kapitel ließ' : `Keins der ${uebersprungen.length} Kapitel ließ`} sich als Repertoire nutzen.
          Zugkraft braucht Linien ab der Grundstellung, Aufgaben und Endspiele gehen deshalb nicht.
        {/if}
      </p>
      <details class="hinweise">
        <summary>{t('Einzelheiten', 'Details')}</summary>
        <ul>
          {#each uebersprungen.slice(0, 8) as u, i (i)}<li>{u}</li>{/each}
          {#if uebersprungen.length > 8}<li>{t('und', 'and')} {uebersprungen.length - 8} {t('weitere', 'more')}</li>{/if}
        </ul>
      </details>
    {/if}
  {/if}
</section>

<style>
  .import {
    margin: 0;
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
  h4 {
    margin: 1.1rem 0 0.4rem;
    font-size: var(--schrift-neben);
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
    font-size: var(--schrift-neben);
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
    font-size: var(--schrift-neben);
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
    font-size: var(--schrift-text);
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
    font-size: var(--schrift-klein);
  }
  .aufteilung {
    margin: -0.2rem 0 0.75rem;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .kapitelwahl {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: var(--schrift-neben);
    margin-bottom: 0.5rem;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* Lange Namen wie "Abtauschvariante: 7.Lc4 & 12.Dd2 Teil 1" brechen in der Kapitelliste um */
  .kapitel .name {
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .herkunft {
    flex: none;
    font-size: var(--schrift-klein);
    padding: 0.05rem 0.35rem;
    border-radius: 999px;
    background: var(--akzent-dunkel);
    color: var(--text);
  }
  .stift {
    flex: none;
    border: none;
    background: none;
    padding: 0 0.25rem;
    color: var(--text-sehr-leise);
    font-size: var(--schrift-neben);
  }
  .stift:hover {
    color: var(--akzent);
    background: none;
  }
  .umbenennen {
    min-width: 0;
  }
  .umbenennen input {
    width: 100%;
    font-size: var(--schrift-text);
    padding: 0.2rem 0.4rem;
  }
  .alle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-top: 0.4rem;
    padding: 0.45rem 0.5rem;
    border-radius: var(--radius-klein);
    background: var(--grund);
    font-weight: 600;
  }
  .alle select {
    font-size: var(--schrift-neben);
    padding: 0.25rem 0.4rem;
  }
  .kapitel {
    list-style: none;
    margin: 0.4rem 0 0;
    padding: 0;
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
    font-size: var(--schrift-text);
  }
  .zahlen {
    grid-column: 1;
    padding-left: 1.5rem;
    font-size: var(--schrift-klein);
    color: var(--text-sehr-leise);
  }
  .kapitel select {
    grid-column: 2;
    grid-row: 1 / span 2;
    font-size: var(--schrift-neben);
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
  /* Bleibt beim Scrollen durch viele Kapitel unten stehen */
  .knoepfe.fest {
    position: sticky;
    /* Gleicht den unteren Innenabstand des Reiters aus, sonst scheinen darunter Zeilen durch */
    bottom: -1.4rem;
    z-index: 1;
    margin: 0 -0.9rem -0.9rem;
    padding: 0.7rem 0.9rem;
    background: var(--flaeche-hoch);
    border-top: 1px solid var(--rand);
    border-radius: 0 0 var(--radius-klein) var(--radius-klein);
  }
  @media (max-width: 900px) {
    .knoepfe.fest {
      bottom: 0;
    }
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

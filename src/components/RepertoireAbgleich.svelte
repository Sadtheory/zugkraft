<!--
  Abgleich der letzten Lichess-Partien mit dem eigenen Repertoire:
  wo man selbst abgewichen ist, wo der Gegner einen unvorbereiteten Zug gespielt hat
  und wie lange die Partien im Repertoire geblieben sind.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { farbeText, gebiet, mehrzahl, sprache, t } from '../sprache/sprache.svelte'
  import type Schachbrett from './Schachbrett.svelte'
  import { partien, type LichessPartie } from '../lichess/api'
  import { AB_ZUG_WAHL, abweichungsWahl } from '../analyse/abweichungsWahl.svelte'
  import { anmeldung } from '../lichess/anmeldung.svelte'
  import { kartei } from '../lernen/kartei.svelte'
  import { gleicheAb, type Abgleich, type AbgleichPartie, type Abweichungsgruppe, type Befund, type Lueckengruppe } from '../analyse/repertoireAbgleich'
  import { zugTextKurz } from '../repertoire/pgn'
  import Liniennetz from './Liniennetz.svelte'
  import { baueBaum, baumAusLinie, findeKnoten, type Knoten } from '../repertoire/baum'
  import { familieImBaum, familienFarbe, familienName } from '../repertoire/familie'
  import type { Farbe, Lernkarte } from '../repertoire/typen'

  interface Props {
    brett: ReturnType<typeof Schachbrett> | null
    /** wechselt in den Repertoire-Reiter, um dort eine Antwort anzulegen */
    zumRepertoire: (farbe?: Farbe) => void
  }

  let { brett, zumRepertoire }: Props = $props()

  let anzahl = $state(50)
  let laeuft = $state(false)
  let fehler = $state<string | null>(null)
  // Die geladenen Partien bleiben liegen. Ändert sich die Zuggrenze, eine Absicht oder
  // eine Karte, rechnet der Abgleich ohne neues Laden neu.
  let geladen = $state.raw<{ liste: LichessPartie[]; benutzerId: string } | null>(null)
  const abgleich = $derived<Abgleich | null>(
    geladen
      ? gleicheAb(geladen.liste, geladen.benutzerId, kartei.karten, { abZug: abweichungsWahl.abZug, absicht: abweichungsWahl.schluessel })
      : null,
  )
  let gewaehlt = $state<string | null>(null)
  let meldung = $state<string | null>(null)
  let alleZeigen = $state(false)
  let automatischGestartet = false

  const BEFUND: Record<Befund, { text: () => string; klasse: string }> = {
    ende: { text: () => t('im Repertoire', 'in repertoire'), klasse: 'gut' },
    abweichung: { text: () => t('abgewichen', 'deviated'), klasse: 'schlecht' },
    luecke: { text: () => t('Lücke', 'gap'), klasse: 'warn' },
    fremd: { text: () => t('kein Repertoire', 'no repertoire'), klasse: 'leise' },
    andere: { text: () => t('bewusst anders', 'on purpose'), klasse: 'leise' },
  }

  async function starten() {
    const { token, benutzerId } = anmeldung
    if (!benutzerId || laeuft) return
    laeuft = true
    fehler = null
    meldung = null
    try {
      if (!kartei.geladen) await kartei.laden()
      const liste = await partien(benutzerId, anzahl, token)
      geladen = { liste, benutzerId }
    } catch (f) {
      fehler = t(`Die Partien konnten nicht geladen werden: ${(f as Error).message}`, `Could not load the games: ${(f as Error).message}`)
    } finally {
      laeuft = false
    }
  }

  // Einmal automatisch abgleichen, sobald man angemeldet ist und Karten hat
  $effect(() => {
    if (anmeldung.benutzerId && kartei.geladen && kartei.karten.length && !automatischGestartet) {
      automatischGestartet = true
      void starten()
    }
  })

  function zeigeAbweichung(a: Abweichungsgruppe) {
    gewaehlt = `a|${a.karte.id}|${a.gespielt}`
    brett?.setzeLinie(a.linie, a.karte.farbe)
    brett?.zeigePfeile([
      { san: a.karte.san, farbe: 'green' },
      { san: a.gespielt, farbe: 'red' },
    ])
  }

  /**
   * Legt die ganze Partie auf das Brett, die Stellung steht an der entscheidenden
   * Stelle. Mit den Pfeiltasten geht es von dort vor und zurück.
   */
  function zeigePartie(p: AbgleichPartie) {
    gewaehlt = `p|${p.id}`
    const stelle =
      p.befund === 'abweichung' ? p.linie.length : p.befund === 'luecke' ? p.linie.length + 1 : p.befund === 'ende' ? p.imBuch : 0
    brett?.setzeLinie(p.zuege.slice(0, stelle), p.farbe, p.zuege)
  }

  /**
   * Springt mit Pfeil hoch und runter durch alle Einträge, die aufs Brett können:
   * erst die Abweichungen, dann die Lücken, dann die Partien.
   */
  export function blaettern(richtung: 1 | -1): boolean {
    if (!abgleich) return false
    const eintraege: { schluessel: string; zeigen: () => void }[] = [
      ...abgleich.abweichungen.map((a) => ({ schluessel: `a|${a.karte.id}|${a.gespielt}`, zeigen: () => zeigeAbweichung(a) })),
      ...abgleich.luecken.map((l) => ({ schluessel: `l|${l.linie.join(' ')}|${l.gegnerzug}`, zeigen: () => zeigeLuecke(l) })),
      ...sichtbarePartien.map((p) => ({ schluessel: `p|${p.id}`, zeigen: () => zeigePartie(p) })),
    ]
    if (!eintraege.length) return false
    const i = eintraege.findIndex((e) => e.schluessel === gewaehlt)
    const ziel = i < 0 ? (richtung === 1 ? 0 : eintraege.length - 1) : (i + richtung + eintraege.length) % eintraege.length
    eintraege[ziel].zeigen()
    return true
  }

  function zeigeLuecke(l: Lueckengruppe) {
    gewaehlt = `l|${l.linie.join(' ')}|${l.gegnerzug}`
    brett?.setzeLinie([...l.linie, l.gegnerzug], l.farbe)
  }

  function antwortErgaenzen(l: Lueckengruppe) {
    zeigeLuecke(l)
    zumRepertoire(l.farbe)
  }

  /** Legt Karten sofort fällig, damit sie im nächsten Training drankommen */
  async function wiederholen(karten: Lernkarte[]) {
    const jetzt = new Date()
    const aktuelle = karten
      .map((k) => kartei.karten.find((x) => x.id === k.id))
      .filter((k): k is Lernkarte => !!k && new Date(k.fsrs.due) > jetzt)
    for (const k of aktuelle) await kartei.aktualisieren({ ...k, fsrs: { ...k.fsrs, due: jetzt } })
    meldung = aktuelle.length
      ? t(
          `${aktuelle.length} ${aktuelle.length === 1 ? 'Karte ist' : 'Karten sind'} jetzt im Training fällig.`,
          `${mehrzahl(aktuelle.length, '', '', 'card is', 'cards are')} now due in training.`,
        )
      : t('Diese Karten sind schon fällig.', 'These cards are already due.')
  }

  /** "War Absicht": Die Abweichung verschwindet aus der Liste und zählt künftig nicht mehr */
  function absicht(ab: Abweichungsgruppe) {
    abweichungsWahl.markieren(ab.karte, ab.linie, ab.gespielt)
    meldung = t(
      `${ab.gespielt} zählt künftig nicht mehr als Fehler. Du findest es unter „Bewusst anders gespielt“.`,
      `${ab.gespielt} no longer counts as a mistake. You find it under “Played differently on purpose”.`,
    )
  }

  function istFaellig(k: Lernkarte): boolean {
    const aktuell = kartei.karten.find((x) => x.id === k.id)
    return !!aktuell && new Date(aktuell.fsrs.due) <= kartei.jetzt
  }

  /** "deinem 3. Zug" für den eigenen Zug nach dieser Linie */
  function zugnummer(linie: string[]): number {
    return Math.floor(linie.length / 2) + 1
  }

  function vorZug(linie: string[]): string {
    return linie.length ? t(`Nach ${zugTextKurz(linie, 6)}`, `After ${zugTextKurz(linie, 6)}`) : t('Im ersten Zug', 'On the first move')
  }

  /** Der Weg bis zur Abweichung und wie es im Repertoire weitergegangen wäre */
  function weg(linie: string[], farbe: Farbe): Knoten {
    let k = findeKnoten(baueBaum(kartei.karten, farbe), linie)
    for (let i = 0; i < 3 && k?.kinder.length; i++) k = k.kinder[0]
    return baumAusLinie(k?.pfad ?? linie, farbe)
  }
  const familie = (linie: string[], farbe: Farbe) => familieImBaum(baumAusLinie(linie, farbe))

  /** Der Eintrag, der sein Netz zeigt: der gewählte, am Anfang die häufigste Abweichung */
  const mitNetz = $derived(gewaehlt ?? (abgleich?.abweichungen[0] ? `a|${abgleich.abweichungen[0].karte.id}|${abgleich.abweichungen[0].gespielt}` : null))

  function prozent(teil: number, ganz: number): string {
    return ganz ? `${Math.round((teil / ganz) * 100)} %` : '–'
  }

  function punkteText(punkte: number, anzahl: number): string {
    const p = punkte.toLocaleString(gebiet())
    return t(
      `${p} ${punkte === 1 ? 'Punkt' : 'Punkte'} aus ${anzahl} ${anzahl === 1 ? 'Partie' : 'Partien'}`,
      `${p} ${punkte === 1 ? 'point' : 'points'} from ${anzahl} ${anzahl === 1 ? 'game' : 'games'}`,
    )
  }

  /** Kurzinfo zu einer Partie, etwa "bis Zug 5 · Sieg · 15. Dez." */
  function partieZeile(p: AbgleichPartie): string {
    const teile: string[] = []
    if (p.befund === 'ende') teile.push(`${t('bis Zug', 'to move')} ${Math.max(1, Math.ceil(p.imBuch / 2))}`)
    else if (p.befund !== 'fremd') teile.push(`${t('bei Zug', 'at move')} ${Math.floor(p.linie.length / 2) + 1}`)
    teile.push(p.punkte === 1 ? t('Sieg', 'win') : p.punkte === 0 ? t('Niederlage', 'loss') : t('Remis', 'draw'))
    if (p.datum) teile.push(datum(p.datum))
    return teile.join(' · ')
  }

  function datum(ms?: number): string {
    return ms ? new Date(ms).toLocaleDateString(gebiet(), { day: 'numeric', month: 'short' }) : ''
  }

  const sichtbarePartien = $derived(abgleich ? (alleZeigen ? abgleich.partien : abgleich.partien.slice(0, 12)) : [])
</script>

<section>
  <div class="kopf">
    <h2>{t('Gegen dein Repertoire', 'Against your repertoire')}</h2>
    {#if anmeldung.benutzerId}
      <div class="steuerung">
        <select bind:value={anzahl} disabled={laeuft} aria-label={t('Anzahl Partien', 'Number of games')}>
          {#each [20, 50, 100, 200] as n (n)}<option value={n}>{n} {t('Partien', 'games')}</option>{/each}
        </select>
        <button type="button" onclick={starten} disabled={laeuft || !kartei.karten.length}>
          {laeuft ? t('Lade …', 'Loading …') : abgleich ? t('Neu', 'Again') : t('Abgleichen', 'Compare')}
        </button>
      </div>
    {/if}
  </div>

  {#if !anmeldung.benutzerId}
    <p class="leise">{t('Melde dich mit Lichess an. Zugkraft prüft dann deine letzten Partien gegen dein Repertoire und zeigt dir, wo du abgewichen bist und wo dir eine Antwort fehlt.', 'Sign in with Lichess. Zugkraft then checks your recent games against your repertoire and shows where you deviated and where you are missing an answer.')}</p>
    <button type="button" class="primaer" onclick={() => anmeldung.anmelden()}>{t('Mit Lichess anmelden', 'Sign in with Lichess')}</button>
  {:else if !kartei.karten.length}
    <p class="leise">{t('Du hast noch kein Repertoire. Lege im Reiter „Repertoire“ Linien an oder importiere eine Lichess-Studie, dann kann Zugkraft deine Partien damit vergleichen.', 'You have no repertoire yet. Add lines in the “Repertoire” tab or import a Lichess study, then Zugkraft can compare your games with it.')}</p>
    <button type="button" onclick={() => zumRepertoire()}>{t('Zum Repertoire', 'Go to repertoire')}</button>
  {:else if fehler}
    <p class="meldung schlecht">{fehler}</p>
  {:else if laeuft && !abgleich}
    <p class="leise">{t(`Lade deine letzten ${anzahl} Partien …`, `Loading your last ${anzahl} games …`)}</p>
  {:else if abgleich}
    {@const a = abgleich}
    <label
      class="grenze"
      title={t(
        'Dein erster Zug ist meist die Wahl der Eröffnung. Spielst du oft verschiedene Eröffnungen, stell die Grenze höher.',
        'Your first move is usually the choice of opening. If you often play different openings, set the limit higher.',
      )}
    >
      <span>{t('Abweichungen zählen ab Zug', 'Deviations count from move')}</span>
      <select value={abweichungsWahl.abZug} onchange={(e) => abweichungsWahl.abZugSetzen(Number(e.currentTarget.value))}>
        {#each AB_ZUG_WAHL as n (n)}<option value={n}>{n}</option>{/each}
      </select>
    </label>
    {#if !a.geprueft}
      <p class="leise">
        {t(
          `In deinen letzten ${a.partien.length} Partien kam keine Eröffnung aus deinem Repertoire vor. Prüfe, ob du die Karten für die richtige Farbe angelegt hast.`,
          `None of your last ${a.partien.length} games reached an opening from your repertoire. Check that you created the cards for the right color.`,
        )}
      </p>
    {:else}
      <div class="kacheln">
        <div><strong>{a.geprueft}</strong><span>{t('Partien mit Repertoire', 'Games in repertoire')}</span></div>
        <div class="gut"><strong>{prozent(a.sauber, a.geprueft)}</strong><span>{t('sauber gespielt', 'played cleanly')}</span></div>
        <div><strong>{a.schnittZuege.toLocaleString(gebiet(), { maximumFractionDigits: 1 })}</strong><span>{t('Züge im Repertoire', 'moves in repertoire')}</span></div>
      </div>

      {#if meldung}<p class="meldung gut">{meldung}</p>{/if}

      <h3>{t('Hier bist du abgewichen', 'Where you deviated')}</h3>
      <p class="leise klein hilfe">
        {t(
          'War es ein Fehler, übe die Stellung mit „Fehler – üben“. Hast du bewusst etwas anderes gespielt, etwa zum Ausprobieren, tippe auf „War Absicht“.',
          'If it was a mistake, practice the position with “Mistake – practice”. If you played something else on purpose, for example to try it out, tap “On purpose”.',
        )}
      </p>
      {#if a.abweichungen.length}
        <ul class="befunde">
          {#each a.abweichungen as ab (ab.karte.id + ab.gespielt)}
            {@const schluessel = `a|${ab.karte.id}|${ab.gespielt}`}
            {@const f = familie([...ab.linie, ab.karte.san], ab.karte.farbe)}
            <li class:gewaehlt={gewaehlt === schluessel} class="mitlinie" style="--linie: {familienFarbe(f)}" title={familienName(f)}>
              <div class="zeile">
                <span class="punkt schlecht"></span>
                <span class="text">
                  {#if sprache.aktuell === 'en'}
                    {vorZug(ab.linie)}: On your move {zugnummer(ab.linie)} as {farbeText(ab.karte.farbe)} you played
                    <strong class="rot">{ab.gespielt}</strong>, your repertoire says <strong class="gruen">{ab.karte.san}</strong>.
                  {:else}
                    {vorZug(ab.linie)}: Bei deinem {zugnummer(ab.linie)}. Zug als {farbeText(ab.karte.farbe)} hast du
                    <strong class="rot">{ab.gespielt}</strong> gespielt, dein Repertoire sagt <strong class="gruen">{ab.karte.san}</strong>.
                  {/if}
                </span>
                <span class="anzahl" title={t('so oft in deinen Partien', 'this often in your games')}>{ab.anzahl}×</span>
              </div>
              {#if mitNetz === schluessel}
                <Liniennetz wurzel={weg(ab.linie, ab.karte.farbe)} jetzt={kartei.jetzt} umweg={{ nach: ab.linie.join(' '), san: ab.gespielt }} />
              {/if}
              <div class="aktionen">
                <button type="button" onclick={() => zeigeAbweichung(ab)}>{t('Auf dem Brett', 'On the board')}</button>
                {#if istFaellig(ab.karte)}
                  <span class="leise klein">✓ {t('im Training fällig', 'due in training')}</span>
                {:else}
                  <button
                    type="button"
                    class="fehler"
                    onclick={() => wiederholen([ab.karte])}
                    title={t('Die Karte kommt sofort ins Training', 'The card goes into training right away')}>{t('Fehler – üben', 'Mistake – practice')}</button
                  >
                {/if}
                <button
                  type="button"
                  onclick={() => absicht(ab)}
                  title={t('Du hast das bewusst gespielt. Es zählt künftig nicht mehr als Fehler.', 'You played this on purpose. It will no longer count as a mistake.')}
                  >{t('War Absicht', 'On purpose')}</button
                >
                <span class="leise klein">{punkteText(ab.punkte, ab.anzahl)}</span>
              </div>
            </li>
          {/each}
        </ul>
        {@const offen = a.abweichungen.filter((ab) => !istFaellig(ab.karte))}
        {#if a.abweichungen.length > 1 && offen.length > 1}
          <button type="button" class="primaer breit" onclick={() => wiederholen(offen.map((ab) => ab.karte))}>
            {offen.length === a.abweichungen.length
              ? t(`Alle ${offen.length} Fehler üben`, `Practice all ${offen.length} mistakes`)
              : t(`Die übrigen ${offen.length} Fehler üben`, `Practice the remaining ${offen.length} mistakes`)}
          </button>
        {/if}
      {:else}
        <p class="leise">{t('Keine einzige Abweichung. Wo dein Repertoire etwas vorgibt, hast du es auch gespielt.', 'Not a single deviation. Wherever your repertoire has a move, you played it.')}</p>
      {/if}

      <h3>{t('Hier fehlt dir eine Antwort', 'Where you lack an answer')}</h3>
      {#if a.luecken.length}
        <ul class="befunde">
          {#each a.luecken as l (l.farbe + l.linie.join(' ') + l.gegnerzug)}
            {@const schluessel = `l|${l.linie.join(' ')}|${l.gegnerzug}`}
            {@const f = familie([...l.linie, l.gegnerzug], l.farbe)}
            <li class:gewaehlt={gewaehlt === schluessel} class="mitlinie" style="--linie: {familienFarbe(f)}" title={familienName(f)}>
              <div class="zeile">
                <span class="punkt warn"></span>
                <span class="text">
                  {#if sprache.aktuell === 'en'}
                    {vorZug(l.linie)} your opponent played <strong>{l.gegnerzug}</strong>. As {farbeText(l.farbe)} you have nothing prepared for it yet.
                  {:else}
                    {vorZug(l.linie)} spielte dein Gegner <strong>{l.gegnerzug}</strong>. Darauf hast du als {farbeText(l.farbe)} noch nichts vorbereitet.
                  {/if}
                </span>
                <span class="anzahl" title={t('so oft in deinen Partien', 'this often in your games')}>{l.anzahl}×</span>
              </div>
              {#if mitNetz === schluessel}
                <Liniennetz wurzel={weg(l.linie, l.farbe)} jetzt={kartei.jetzt} umweg={{ nach: l.linie.join(' '), san: l.gegnerzug }} />
              {/if}
              <div class="aktionen">
                <button type="button" onclick={() => zeigeLuecke(l)}>{t('Auf dem Brett', 'On the board')}</button>
                <button type="button" onclick={() => antwortErgaenzen(l)}>{t('Antwort ergänzen', 'Add an answer')}</button>
                <span class="leise klein">{punkteText(l.punkte, l.anzahl)}</span>
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="leise">{t('Deine Gegner haben dich nie mit einem Zug überrascht, den du nicht vorbereitet hast.', 'Your opponents never surprised you with a move you had not prepared.')}</p>
      {/if}
    {/if}

    {#if a.andere || abweichungsWahl.absichten.length}
      <h3>{t('Bewusst anders gespielt', 'Played differently on purpose')}</h3>
      {#if a.andere}
        <p class="leise klein">
          {t(
            `${a.andere === 1 ? 'Eine Partie zählt' : `${a.andere} Partien zählen`} nicht als Fehler: Du bist vor Zug ${abweichungsWahl.abZug} abgewichen oder hast es als Absicht markiert.`,
            `${a.andere === 1 ? 'One game does' : `${a.andere} games do`} not count as a mistake: you deviated before move ${abweichungsWahl.abZug} or marked it as on purpose.`,
          )}
        </p>
      {/if}
      {#if abweichungsWahl.absichten.length}
        <ul class="absichten">
          {#each abweichungsWahl.absichten as ab (ab.schluessel)}
            <li>
              <span>
                {vorZug(ab.linie)}: <strong>{ab.gespielt}</strong>
                <span class="leise">{t('statt', 'instead of')} {ab.san}</span>
              </span>
              <button
                type="button"
                class="link"
                onclick={() => abweichungsWahl.aufheben(ab.schluessel)}
                title={t('Diese Abweichung zählt wieder als Fehler', 'This deviation counts as a mistake again')}>{t('Doch ein Fehler', 'Mistake after all')}</button
              >
            </li>
          {/each}
        </ul>
      {/if}
    {/if}

    <h3>{t('Deine letzten Partien', 'Your recent games')}</h3>
    <ul class="partien">
      {#each sichtbarePartien as p (p.id)}
        <li>
          <span class="stein" class:schwarz={p.farbe === 'black'} title={t(`du spielst ${farbeText(p.farbe)}`, `you play ${farbeText(p.farbe)}`)}></span>
          <span class="mitte">
            <a href="https://lichess.org/{p.id}{p.farbe === 'black' ? '/black' : ''}" target="_blank" rel="noopener">{t('gegen', 'vs')} {p.gegner}</a>
            <span class="leise klein">{p.eroeffnung}</span>
          </span>
          <span class="rechts">
            <button
              type="button"
              class="aufbrett"
              class:gewaehlt={gewaehlt === `p|${p.id}`}
              onclick={() => zeigePartie(p)}
              title={t('Partie auf dem Brett zeigen, mit den Pfeiltasten durchgehen', 'Show the game on the board, step through with the arrow keys')}>{t('Auf dem Brett', 'On the board')}</button
            >
            <span class="marke {BEFUND[p.befund].klasse}">{BEFUND[p.befund].text()}</span>
            <span class="leise klein">{partieZeile(p)}</span>
          </span>
        </li>
      {/each}
    </ul>
    {#if a.partien.length > 12}
      <button type="button" class="breit" onclick={() => (alleZeigen = !alleZeigen)}>
        {alleZeigen ? t('Weniger zeigen', 'Show fewer') : t(`Alle ${a.partien.length} Partien zeigen`, `Show all ${a.partien.length} games`)}
      </button>
    {/if}
  {/if}
</section>

<style>
  /* Der Balken links trägt die Farbe der Eröffnung, dieselbe wie im Netz */
  .befunde li.mitlinie.mitlinie {
    border-left: 5px solid var(--linie);
  }
  .kopf {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  h2 {
    margin: 0.3rem 0;
    font-size: 1.15rem;
  }
  h3 {
    font-size: var(--schrift-klein);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
    margin: 1.5rem 0 0.6rem;
  }
  .steuerung {
    display: flex;
    gap: 0.4rem;
  }
  .steuerung select,
  .steuerung button {
    font-size: var(--schrift-neben);
    padding: 0.3rem 0.6rem;
  }
  .leise {
    color: var(--text-leise);
    font-size: var(--schrift-text);
  }
  .klein {
    font-size: var(--schrift-klein);
  }
  .breit {
    width: 100%;
    margin-top: 0.6rem;
  }
  .meldung {
    font-size: var(--schrift-text);
    margin: 0.8rem 0 0;
  }
  .meldung.gut {
    color: var(--gut);
  }
  .meldung.schlecht {
    color: var(--schlecht);
  }
  .kacheln {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
    margin-top: 1rem;
  }
  .kacheln div {
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    padding: 0.6rem 0.7rem;
  }
  .kacheln strong {
    display: block;
    font-size: 1.3rem;
  }
  .kacheln .gut strong {
    color: var(--gut);
  }
  .kacheln span {
    font-size: var(--schrift-klein);
    color: var(--text-leise);
  }
  .befunde {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }
  .befunde li {
    /* Das Netz scrollt in sich, es soll den Eintrag nicht breiter machen */
    min-width: 0;
    padding: 0.65rem 0.75rem;
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
  }
  .befunde li.gewaehlt {
    border-color: var(--akzent);
  }
  .zeile {
    display: flex;
    gap: 0.55rem;
    align-items: flex-start;
    font-size: var(--schrift-text);
    line-height: 1.4;
  }
  .text {
    flex: 1;
  }
  .punkt {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-top: 0.4rem;
  }
  .punkt.schlecht {
    background: var(--schlecht);
  }
  .punkt.warn {
    background: var(--warnung);
  }
  .rot {
    color: var(--schlecht);
  }
  .gruen {
    color: var(--gut);
  }
  .anzahl {
    flex: none;
    font-size: var(--schrift-klein);
    font-weight: 700;
    color: var(--text-leise);
    background: var(--grund);
    border-radius: 999px;
    padding: 0.05rem 0.45rem;
  }
  .aktionen {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    margin: 0.55rem 0 0 1.1rem;
  }
  .aktionen button {
    font-size: var(--schrift-neben);
    padding: 0.25rem 0.6rem;
  }
  .aktionen button.fehler {
    border-color: var(--akzent-dunkel);
    color: var(--akzent);
  }
  .hilfe {
    margin: -0.3rem 0 0.6rem;
  }
  .grenze {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0.4rem 0 0;
    font-size: var(--schrift-neben);
    color: var(--text-leise);
  }
  .grenze select {
    font-size: var(--schrift-neben);
    padding: 0.15rem 0.3rem;
  }
  .absichten {
    list-style: none;
    margin: 0.4rem 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: var(--schrift-neben);
  }
  .absichten li {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.6rem;
  }
  .link {
    background: none;
    border: none;
    padding: 0;
    font-size: var(--schrift-neben);
    color: var(--akzent);
    text-decoration: underline;
    white-space: nowrap;
  }
  .partien {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .aufbrett {
    padding: 0.1rem 0.45rem;
    font-size: var(--schrift-klein);
    white-space: nowrap;
  }
  .aufbrett.gewaehlt {
    border-color: var(--akzent);
    color: var(--akzent);
  }
  .partien li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--rand);
  }
  .stein {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #e7e9ef;
    border: 1px solid #59617a;
  }
  .stein.schwarz {
    background: #0a0c10;
  }
  .mitte {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .mitte a {
    color: var(--text);
    text-decoration: none;
    font-size: var(--schrift-text);
  }
  .mitte a:hover {
    color: var(--akzent);
  }
  .mitte .klein {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .rechts {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.1rem;
    text-align: right;
  }
  .marke {
    font-size: var(--schrift-klein);
    font-weight: 600;
    padding: 0.05rem 0.45rem;
    border-radius: 999px;
    background: var(--grund);
    white-space: nowrap;
  }
  .marke.gut {
    color: var(--gut);
  }
  .marke.schlecht {
    color: var(--schlecht);
  }
  .marke.warn {
    color: var(--warnung);
  }
  .marke.leise {
    color: var(--text-sehr-leise);
  }
</style>

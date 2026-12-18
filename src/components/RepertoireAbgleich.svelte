<!--
  Abgleich der letzten Lichess-Partien mit dem eigenen Repertoire:
  wo man selbst abgewichen ist, wo der Gegner einen unvorbereiteten Zug gespielt hat
  und wie lange die Partien im Repertoire geblieben sind.
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import type Schachbrett from './Schachbrett.svelte'
  import { partien } from '../lichess/api'
  import { anmeldung } from '../lichess/anmeldung.svelte'
  import { kartei } from '../lernen/kartei.svelte'
  import { gleicheAb, type Abgleich, type AbgleichPartie, type Abweichungsgruppe, type Befund, type Lueckengruppe } from '../analyse/repertoireAbgleich'
  import { zugTextKurz } from '../repertoire/pgn'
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
  let abgleich = $state.raw<Abgleich | null>(null)
  let gewaehlt = $state<string | null>(null)
  let meldung = $state<string | null>(null)
  let alleZeigen = $state(false)
  let automatischGestartet = false

  const FARBNAME = { white: 'Weiß', black: 'Schwarz' } as const
  const BEFUND: Record<Befund, { text: string; klasse: string }> = {
    ende: { text: 'im Repertoire', klasse: 'gut' },
    abweichung: { text: 'abgewichen', klasse: 'schlecht' },
    luecke: { text: 'Lücke', klasse: 'warn' },
    fremd: { text: 'kein Repertoire', klasse: 'leise' },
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
      abgleich = gleicheAb(liste, benutzerId, kartei.karten)
    } catch (f) {
      fehler = `Die Partien konnten nicht geladen werden: ${(f as Error).message}`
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
      ? `${aktuelle.length} ${aktuelle.length === 1 ? 'Karte ist' : 'Karten sind'} jetzt im Training fällig.`
      : 'Diese Karten sind schon fällig.'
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
    return linie.length ? `Nach ${zugTextKurz(linie, 6)}` : 'Im ersten Zug'
  }

  function prozent(teil: number, ganz: number): string {
    return ganz ? `${Math.round((teil / ganz) * 100)} %` : '–'
  }

  function punkteText(punkte: number, anzahl: number): string {
    const p = punkte.toLocaleString('de-DE')
    return `${p} ${punkte === 1 ? 'Punkt' : 'Punkte'} aus ${anzahl} ${anzahl === 1 ? 'Partie' : 'Partien'}`
  }

  /** Kurzinfo zu einer Partie, etwa "bis Zug 5 · Sieg · 15. Dez." */
  function partieZeile(p: AbgleichPartie): string {
    const teile: string[] = []
    if (p.befund === 'ende') teile.push(`bis Zug ${Math.max(1, Math.ceil(p.imBuch / 2))}`)
    else if (p.befund !== 'fremd') teile.push(`bei Zug ${Math.floor(p.linie.length / 2) + 1}`)
    teile.push(p.punkte === 1 ? 'Sieg' : p.punkte === 0 ? 'Niederlage' : 'Remis')
    if (p.datum) teile.push(datum(p.datum))
    return teile.join(' · ')
  }

  function datum(ms?: number): string {
    return ms ? new Date(ms).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }) : ''
  }

  const sichtbarePartien = $derived(abgleich ? (alleZeigen ? abgleich.partien : abgleich.partien.slice(0, 12)) : [])
</script>

<section>
  <div class="kopf">
    <h2>Gegen dein Repertoire</h2>
    {#if anmeldung.benutzerId}
      <div class="steuerung">
        <select bind:value={anzahl} disabled={laeuft} aria-label="Anzahl Partien">
          <option value={20}>20 Partien</option>
          <option value={50}>50 Partien</option>
          <option value={100}>100 Partien</option>
          <option value={200}>200 Partien</option>
        </select>
        <button type="button" onclick={starten} disabled={laeuft || !kartei.karten.length}>
          {laeuft ? 'Lade …' : abgleich ? 'Neu' : 'Abgleichen'}
        </button>
      </div>
    {/if}
  </div>

  {#if !anmeldung.benutzerId}
    <p class="leise">Melde dich mit Lichess an. Zugkraft prüft dann deine letzten Partien gegen dein Repertoire und zeigt dir, wo du abgewichen bist und wo dir eine Antwort fehlt.</p>
    <button type="button" class="primaer" onclick={() => anmeldung.anmelden()}>Mit Lichess anmelden</button>
  {:else if !kartei.karten.length}
    <p class="leise">Du hast noch kein Repertoire. Lege im Reiter „Repertoire“ Linien an oder importiere eine Lichess-Studie, dann kann Zugkraft deine Partien damit vergleichen.</p>
    <button type="button" onclick={() => zumRepertoire()}>Zum Repertoire</button>
  {:else if fehler}
    <p class="meldung schlecht">{fehler}</p>
  {:else if laeuft && !abgleich}
    <p class="leise">Lade deine letzten {anzahl} Partien …</p>
  {:else if abgleich}
    {@const a = abgleich}
    {#if !a.geprueft}
      <p class="leise">
        In deinen letzten {a.partien.length} Partien kam keine Eröffnung aus deinem Repertoire vor. Prüfe, ob du die Karten für die richtige Farbe angelegt hast.
      </p>
    {:else}
      <div class="kacheln">
        <div><strong>{a.geprueft}</strong><span>Partien mit Repertoire</span></div>
        <div class="gut"><strong>{prozent(a.sauber, a.geprueft)}</strong><span>sauber gespielt</span></div>
        <div><strong>{a.schnittZuege.toLocaleString('de-DE', { maximumFractionDigits: 1 })}</strong><span>Züge im Repertoire</span></div>
      </div>

      {#if meldung}<p class="meldung gut">{meldung}</p>{/if}

      <h3>Hier bist du abgewichen</h3>
      {#if a.abweichungen.length}
        <ul class="befunde">
          {#each a.abweichungen as ab (ab.karte.id + ab.gespielt)}
            {@const schluessel = `a|${ab.karte.id}|${ab.gespielt}`}
            <li class:gewaehlt={gewaehlt === schluessel}>
              <div class="zeile">
                <span class="punkt schlecht"></span>
                <span class="text">
                  {vorZug(ab.linie)}: Bei deinem {zugnummer(ab.linie)}. Zug als {FARBNAME[ab.karte.farbe]} hast du
                  <strong class="rot">{ab.gespielt}</strong> gespielt, dein Repertoire sagt <strong class="gruen">{ab.karte.san}</strong>.
                </span>
                <span class="anzahl" title="so oft in deinen Partien">{ab.anzahl}×</span>
              </div>
              <div class="aktionen">
                <button type="button" onclick={() => zeigeAbweichung(ab)}>Auf dem Brett</button>
                {#if istFaellig(ab.karte)}
                  <span class="leise klein">✓ im Training fällig</span>
                {:else}
                  <button type="button" onclick={() => wiederholen([ab.karte])}>Jetzt wiederholen</button>
                {/if}
                <span class="leise klein">{punkteText(ab.punkte, ab.anzahl)}</span>
              </div>
            </li>
          {/each}
        </ul>
        {@const offen = a.abweichungen.filter((ab) => !istFaellig(ab.karte))}
        {#if a.abweichungen.length > 1 && offen.length > 1}
          <button type="button" class="primaer breit" onclick={() => wiederholen(offen.map((ab) => ab.karte))}>
            {offen.length === a.abweichungen.length ? 'Alle' : 'Die übrigen'} {offen.length} Stellungen jetzt wiederholen
          </button>
        {/if}
      {:else}
        <p class="leise">Keine einzige Abweichung. Wo dein Repertoire etwas vorgibt, hast du es auch gespielt.</p>
      {/if}

      <h3>Hier fehlt dir eine Antwort</h3>
      {#if a.luecken.length}
        <ul class="befunde">
          {#each a.luecken as l (l.farbe + l.linie.join(' ') + l.gegnerzug)}
            {@const schluessel = `l|${l.linie.join(' ')}|${l.gegnerzug}`}
            <li class:gewaehlt={gewaehlt === schluessel}>
              <div class="zeile">
                <span class="punkt warn"></span>
                <span class="text">
                  {vorZug(l.linie)} spielte dein Gegner <strong>{l.gegnerzug}</strong>. Darauf hast du als {FARBNAME[l.farbe]} noch nichts vorbereitet.
                </span>
                <span class="anzahl" title="so oft in deinen Partien">{l.anzahl}×</span>
              </div>
              <div class="aktionen">
                <button type="button" onclick={() => zeigeLuecke(l)}>Auf dem Brett</button>
                <button type="button" onclick={() => antwortErgaenzen(l)}>Antwort ergänzen</button>
                <span class="leise klein">{punkteText(l.punkte, l.anzahl)}</span>
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="leise">Deine Gegner haben dich nie mit einem Zug überrascht, den du nicht vorbereitet hast.</p>
      {/if}
    {/if}

    <h3>Deine letzten Partien</h3>
    <ul class="partien">
      {#each sichtbarePartien as p (p.id)}
        <li>
          <span class="stein" class:schwarz={p.farbe === 'black'} title="du spielst {FARBNAME[p.farbe]}"></span>
          <span class="mitte">
            <a href="https://lichess.org/{p.id}{p.farbe === 'black' ? '/black' : ''}" target="_blank" rel="noopener">gegen {p.gegner}</a>
            <span class="leise klein">{p.eroeffnung}</span>
          </span>
          <span class="rechts">
            <button
              type="button"
              class="aufbrett"
              class:gewaehlt={gewaehlt === `p|${p.id}`}
              onclick={() => zeigePartie(p)}
              title="Partie auf dem Brett zeigen, mit den Pfeiltasten durchgehen">Auf dem Brett</button
            >
            <span class="marke {BEFUND[p.befund].klasse}">{BEFUND[p.befund].text}</span>
            <span class="leise klein">{partieZeile(p)}</span>
          </span>
        </li>
      {/each}
    </ul>
    {#if a.partien.length > 12}
      <button type="button" class="breit" onclick={() => (alleZeigen = !alleZeigen)}>
        {alleZeigen ? 'Weniger zeigen' : `Alle ${a.partien.length} Partien zeigen`}
      </button>
    {/if}
  {/if}
</section>

<style>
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
    font-size: 0.78rem;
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
    font-size: 0.85rem;
    padding: 0.3rem 0.6rem;
  }
  .leise {
    color: var(--text-leise);
    font-size: 0.9rem;
  }
  .klein {
    font-size: 0.78rem;
  }
  .breit {
    width: 100%;
    margin-top: 0.6rem;
  }
  .meldung {
    font-size: 0.88rem;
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
    font-size: 0.75rem;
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
    font-size: 0.9rem;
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
    background: #fbbf24;
  }
  .rot {
    color: var(--schlecht);
  }
  .gruen {
    color: var(--gut);
  }
  .anzahl {
    flex: none;
    font-size: 0.78rem;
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
    font-size: 0.8rem;
    padding: 0.25rem 0.6rem;
  }
  .partien {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .aufbrett {
    padding: 0.1rem 0.45rem;
    font-size: 0.72rem;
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
    font-size: 0.9rem;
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
    font-size: 0.72rem;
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
    color: #fbbf24;
  }
  .marke.leise {
    color: var(--text-sehr-leise);
  }
</style>

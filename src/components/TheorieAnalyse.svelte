<!--
  Wertet nach dem Lichess-Login die eigenen Partien gegen die Meistertheorie aus
  und zeigt Stärken, Schwächen und wiederkehrende Fehler
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { bibliothek } from '../lernen/bibliothek.svelte'
  import { partien } from '../lichess/api'
  import { anmeldung } from '../lichess/anmeldung.svelte'
  import { analysierePartien, type Fortschritt } from '../analyse/partieAnalyse'
  import { anzahlAnfragen } from '../analyse/theorie'
  import { erstelleRueckmeldung, type Rueckmeldung, type WiederkehrenderFehler } from '../analyse/rueckmeldung'
  import type Schachbrett from './Schachbrett.svelte'
  import type { Vorgabe } from './Schachbrett.svelte'
  import { kartei } from '../lernen/kartei.svelte'
  import { karteAusAbweichung } from '../repertoire/karten'
  import { kurzeFen } from '../repertoire/typen'

  interface Props {
    /** zeigt eine Stellung mit Pfeilen auf dem großen Brett */
    zeigeStellung: (vorgabe: Vorgabe) => void
    /** das große Brett, um die Linie bis zur Stellung aufzustellen */
    brett?: ReturnType<typeof Schachbrett> | null
  }

  let { zeigeStellung, brett = null }: Props = $props()

  let anzahl = $state(30)
  let laeuft = $state(false)
  let fortschritt = $state<Fortschritt | null>(null)
  let anfragen = $state(0)
  let fehler = $state<string | null>(null)
  let rueckmeldung = $state<Rueckmeldung | null>(null)
  let gewaehlt = $state<string | null>(null)
  let automatischGestartet = false

  async function starten() {
    const { token, benutzerId } = anmeldung
    if (!token || !benutzerId || laeuft) return
    laeuft = true
    fehler = null
    rueckmeldung = null
    try {
      const liste = await partien(benutzerId, anzahl, token)
      const ergebnisse = await analysierePartien(liste, benutzerId, token, (f) => {
        fortschritt = f
        anfragen = anzahlAnfragen()
      })
      rueckmeldung = erstelleRueckmeldung(ergebnisse)
    } catch (f) {
      fehler = (f as Error).message
    } finally {
      laeuft = false
      fortschritt = null
    }
  }

  // Sobald die Verbindung zu Lichess steht, einmal automatisch auswerten
  $effect(() => {
    if (anmeldung.benutzerId && !automatischGestartet) {
      automatischGestartet = true
      void starten()
    }
  })

  function zeigeFehler(f: WiederkehrenderFehler) {
    gewaehlt = f.fen + f.gespielt
    const pfeile = [
      ...(f.theorie[0] ? [{ san: f.theorie[0], farbe: 'green' as const }] : []),
      { san: f.gespielt, farbe: 'red' as const },
    ]
    // Mit der ganzen Linie ab der Grundstellung gehen danach auch die Pfeiltasten
    if (brett) {
      brett.setzeLinie(f.linie, f.farbe, [...f.linie, f.gespielt])
      brett.zeigePfeile(pfeile)
    } else zeigeStellung({ fen: f.fen, orientierung: f.farbe, pfeile })
  }

  /** Springt mit Pfeil hoch und runter zum vorigen oder nächsten Fehler der Liste */
  export function blaettern(richtung: 1 | -1): boolean {
    const liste = rueckmeldung?.fehler ?? []
    if (!liste.length) return false
    const i = liste.findIndex((f) => f.fen + f.gespielt === gewaehlt)
    const ziel = i < 0 ? (richtung === 1 ? 0 : liste.length - 1) : (i + richtung + liste.length) % liste.length
    zeigeFehler(liste[ziel])
    return true
  }

  let kartenMeldung = $state<string | null>(null)

  /** Nur Abweichungen, für die es einen Theoriezug gibt, taugen als Lernkarte */
  function alsKarte(f: WiederkehrenderFehler) {
    return f.theorie[0] ? karteAusAbweichung(f.linie, f.theorie[0], f.farbe, f.eroeffnung) : null
  }

  function inKartei(f: WiederkehrenderFehler): boolean {
    return kartei.hatStellung(f.farbe, kurzeFen(f.fen))
  }

  async function lernen(liste: WiederkehrenderFehler[]) {
    const karten = liste.map(alsKarte).filter((k) => k !== null)
    let neu = 0
    for (const farbe of ['white', 'black'] as const) {
      const eigene = karten.filter((k) => k.farbe === farbe)
      if (eigene.length) neu += (await bibliothek.linienAufnehmen((await bibliothek.standard(farbe)).id, eigene)).neu
    }
    kartenMeldung = `${neu} neue Lernkarte${neu === 1 ? '' : 'n'} im Training.`
  }

  function zahl(wert: number): string {
    return wert.toLocaleString('de-DE', { maximumFractionDigits: 1 })
  }
</script>

<section>
  <div class="kopf">
    <h2>Gegen die Meistertheorie</h2>
    {#if anmeldung.benutzerId}
      <div class="steuerung">
        <select bind:value={anzahl} disabled={laeuft} aria-label="Anzahl Partien">
          <option value={20}>20 Partien</option>
          <option value={30}>30 Partien</option>
          <option value={50}>50 Partien</option>
          <option value={100}>100 Partien</option>
        </select>
        <button type="button" onclick={starten} disabled={laeuft}>{rueckmeldung ? 'Neu' : 'Auswerten'}</button>
      </div>
    {/if}
  </div>

  {#if !anmeldung.benutzerId}
    <div class="leer" style="padding-top: 0">
      <div class="symbol">♜</div>
      <p>Melde dich mit Lichess an. Zugkraft prüft dann deine letzten Partien gegen die Meistertheorie und sagt dir, wo du sicher bist und woran du arbeiten solltest.</p>
      <button type="button" class="primaer" onclick={() => anmeldung.anmelden()}>Mit Lichess anmelden</button>
    </div>
  {:else}
    {#if laeuft}
      <div class="lade">
        {#if fortschritt}
          <div class="ladetext">
            <span>Partie {fortschritt.partie} von {fortschritt.partienGesamt}</span>
            <span class="leise">{anfragen} Stellungen abgefragt</span>
          </div>
          <div class="leiste"><div style:width="{(100 * fortschritt.partie) / fortschritt.partienGesamt}%"></div></div>
        {:else}
          <div class="ladetext"><span>Lade deine Partien von Lichess …</span></div>
          <div class="leiste unbestimmt"><div></div></div>
        {/if}
        <p class="hinweis">Lichess erlaubt nur eine Anfrage nach der anderen. Beim ersten Mal dauert das ein paar Minuten, danach geht es schnell.</p>
      </div>
    {/if}

    {#if fehler}
      <p class="fehler">Die Auswertung ist fehlgeschlagen: {fehler}</p>
    {/if}

    {#if rueckmeldung}
      <div class="kacheln">
        <div class="kachel">
          <div class="wert">{rueckmeldung.partien}</div>
          <div class="label">Partien</div>
        </div>
        <div class="kachel">
          <div class="wert">{zahl(rueckmeldung.mittlereTiefe)}</div>
          <div class="label">Ø Züge in Theorie</div>
        </div>
        <div class="kachel">
          <div class="wert gut">{rueckmeldung.punkteInTheorie ?? '–'}<small>%</small></div>
          <div class="label">Punkte in Theorie</div>
        </div>
        <div class="kachel">
          <div class="wert schlecht">{rueckmeldung.punkteNachEigenerAbweichung ?? '–'}<small>%</small></div>
          <div class="label">nach eigener Abweichung</div>
        </div>
      </div>

      <p class="zusammenfassung">{rueckmeldung.zusammenfassung}</p>
      {#if rueckmeldung.tiefste}
        <p class="leise">Am weitesten warst du mit {zahl(rueckmeldung.tiefste.zuege)} Zügen in der {rueckmeldung.tiefste.variante}.</p>
      {/if}

      <h3><span class="marker gut"></span>Hier bist du gut</h3>
      {#if rueckmeldung.staerken.length}
        {#each rueckmeldung.staerken as h (h.text)}
          <article class="hinweiskarte gut">
            <div class="titel">{h.statistik.eroeffnung} <span class="farbe">{h.statistik.farbe === 'white' ? 'Weiß' : 'Schwarz'}</span></div>
            <p>{h.text}</p>
          </article>
        {/each}
      {:else}
        <p class="leise">Noch keine Eröffnung, die du mehrfach sicher bis tief in die Theorie spielst.</p>
      {/if}

      <h3><span class="marker schlecht"></span>Darin musst du dich verbessern</h3>
      {#if rueckmeldung.schwaechen.length}
        {#each rueckmeldung.schwaechen as h (h.text)}
          <article class="hinweiskarte schlecht">
            <div class="titel">{h.statistik.eroeffnung} <span class="farbe">{h.statistik.farbe === 'white' ? 'Weiß' : 'Schwarz'}</span></div>
            <p>{h.text}</p>
            {#if h.fehler}
              <button type="button" class="klein" onclick={() => zeigeFehler(h.fehler!)}>Auf dem Brett zeigen</button>
            {/if}
          </article>
        {/each}
      {:else}
        <p class="leise">Du hast in diesen Partien nie als Erste die Theorie verlassen. Sehr gut!</p>
      {/if}

      {#if rueckmeldung.fehler.length}
        {@const offen = rueckmeldung.fehler.filter((f) => f.theorie[0] && !inKartei(f))}
        <h3><span class="marker"></span>Deine häufigsten Abweichungen</h3>
        <ul class="fehlerliste">
          {#each rueckmeldung.fehler as f (f.fen + f.gespielt)}
            <li>
              <button type="button" class="eintrag" class:aktiv={gewaehlt === f.fen + f.gespielt} onclick={() => zeigeFehler(f)}>
                <span class="zugpaar">
                  <span class="falsch">{f.gespielt}</span>
                  <span class="pfeil">→</span>
                  <span class="richtig">{f.theorie[0] ?? '?'}</span>
                </span>
                <span class="text">{f.text}</span>
                {#if f.anzahl > 1}<span class="mal">{f.anzahl}×</span>{/if}
              </button>
              {#if f.theorie[0]}
                {#if inKartei(f)}
                  <span class="gelernt">✓ im Training</span>
                {:else}
                  <button type="button" class="lernen" onclick={() => lernen([f])}>+ Lernkarte</button>
                {/if}
              {/if}
            </li>
          {/each}
        </ul>
        {#if offen.length > 1}
          <button type="button" class="primaer alle" onclick={() => lernen(offen)}>Alle {offen.length} als Lernkarten übernehmen</button>
        {/if}
        {#if kartenMeldung}<p class="meldung">{kartenMeldung}</p>{/if}
        <p class="hinweis">Klick auf eine Abweichung. Auf dem Brett zeigt ein grüner Pfeil den Theoriezug und ein roter deinen Zug. Als Lernkarte übt das Training den Theoriezug.</p>
      {/if}
    {/if}
  {/if}
</section>

<style>
  .kopf {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }
  h2 {
    margin: 0;
    font-size: 0.78rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-leise);
    margin: 1.5rem 0 0.6rem;
  }
  .marker {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    background: var(--akzent);
  }
  .marker.gut {
    background: var(--gut);
  }
  .marker.schlecht {
    background: var(--schlecht);
  }
  .steuerung {
    display: flex;
    gap: 0.4rem;
  }
  .steuerung select,
  .steuerung button {
    padding: 0.3rem 0.6rem;
    font-size: 0.85rem;
  }
  .leise {
    color: var(--text-leise);
    font-size: 0.9rem;
  }
  .hinweis {
    color: var(--text-sehr-leise);
    font-size: 0.82rem;
  }
  .fehler {
    color: var(--schlecht);
  }

  /* Leerzustand vor dem Login */
  .leer {
    text-align: center;
    padding: 1.5rem 0.5rem;
  }
  .leer .symbol {
    font-size: 2.6rem;
    color: var(--akzent);
    opacity: 0.8;
  }
  .leer p {
    color: var(--text-leise);
    margin: 0.5rem 0 1.2rem;
  }

  /* Fortschritt */
  .lade {
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    padding: 0.9rem 1rem 0.2rem;
    margin-bottom: 1rem;
  }
  .ladetext {
    display: flex;
    justify-content: space-between;
    font-size: 0.9rem;
    margin-bottom: 0.5rem;
  }
  .leiste {
    height: 6px;
    border-radius: 3px;
    background: var(--grund);
    overflow: hidden;
  }
  .leiste div {
    height: 100%;
    background: linear-gradient(90deg, var(--akzent), #a5b8ff);
    border-radius: 3px;
    transition: width 0.3s;
  }
  .leiste.unbestimmt div {
    width: 30%;
    animation: wandern 1.2s ease-in-out infinite;
  }
  @keyframes wandern {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(340%);
    }
  }

  /* Kennzahlen */
  .kacheln {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.5rem;
  }
  .kachel {
    background: var(--flaeche-hoch);
    border: 1px solid var(--rand);
    border-radius: var(--radius-klein);
    padding: 0.7rem 0.8rem;
  }
  .wert {
    font-size: 1.5rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
  }
  .wert small {
    font-size: 0.9rem;
    font-weight: 500;
    color: var(--text-leise);
    margin-left: 1px;
  }
  .wert.gut {
    color: var(--gut);
  }
  .wert.schlecht {
    color: var(--schlecht);
  }
  .label {
    font-size: 0.78rem;
    color: var(--text-leise);
  }
  .zusammenfassung {
    margin: 1rem 0 0.3rem;
  }

  /* Stärken und Schwächen */
  .hinweiskarte {
    border: 1px solid var(--rand);
    border-left-width: 3px;
    border-radius: var(--radius-klein);
    padding: 0.7rem 0.9rem;
    margin-bottom: 0.5rem;
  }
  .hinweiskarte.gut {
    border-left-color: var(--gut);
    background: var(--gut-flaeche);
  }
  .hinweiskarte.schlecht {
    border-left-color: var(--schlecht);
    background: var(--schlecht-flaeche);
  }
  .hinweiskarte p {
    margin: 0.3rem 0 0;
    font-size: 0.9rem;
    color: #cdd1dc;
  }
  .titel {
    font-weight: 600;
  }
  .farbe {
    font-size: 0.72rem;
    font-weight: 500;
    color: var(--text-leise);
    border: 1px solid var(--rand);
    border-radius: 999px;
    padding: 0 0.45rem;
    margin-left: 0.3rem;
  }
  .klein {
    margin-top: 0.6rem;
    font-size: 0.82rem;
    padding: 0.3rem 0.7rem;
  }

  /* Wiederkehrende Abweichungen */
  .fehlerliste {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .fehlerliste li {
    margin-bottom: 0.6rem;
  }
  .lernen,
  .gelernt {
    display: inline-block;
    margin-top: 0.3rem;
    font-size: 0.8rem;
  }
  .lernen {
    padding: 0.2rem 0.6rem;
  }
  .gelernt {
    color: var(--gut);
  }
  .alle {
    width: 100%;
    margin-top: 0.4rem;
  }
  .meldung {
    color: var(--gut);
    font-size: 0.88rem;
  }
  .fehlerliste .eintrag {
    width: 100%;
    text-align: left;
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 0.25rem 0.75rem;
    align-items: start;
    margin-bottom: 0.4rem;
    background: var(--flaeche-hoch);
  }
  .fehlerliste .eintrag.aktiv {
    border-color: var(--akzent);
  }
  .zugpaar {
    display: flex;
    gap: 0.3rem;
    font-weight: 700;
    white-space: nowrap;
  }
  .falsch {
    color: var(--schlecht);
  }
  .richtig {
    color: var(--gut);
  }
  .pfeil {
    color: var(--text-sehr-leise);
  }
  .text {
    font-size: 0.85rem;
    color: var(--text-leise);
  }
  .mal {
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--schlecht);
    background: var(--schlecht-flaeche);
    border-radius: 999px;
    padding: 0 0.45rem;
  }
</style>

<!--
  Schachbrett als Svelte-Komponente, eine dünne Hülle um die Klasse Brett
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts" module>
  /** Eine Stellung, die von außen auf das Brett gesetzt wird, etwa aus der Analyse */
  export interface Vorgabe {
    fen: string
    orientierung: 'white' | 'black'
    pfeile: Pfeil[]
  }

  export interface Pfeil {
    san: string
    farbe: 'green' | 'red'
  }
</script>

<script lang="ts">
  import { untrack } from 'svelte'
  import { Brett } from '../board/brett'

  interface Props {
    /** wird nach jeder Änderung mit der neuen FEN und den Zügen in SAN aufgerufen */
    beiAenderung?: (fen: string, verlauf: string[]) => void
    /** wird nur nach Zügen des Nutzers aufgerufen, mit dem Zug in SAN */
    nachZug?: (san: string) => void
    /** neue Vorgabe setzt Stellung, Blickrichtung und Pfeile */
    vorgabe?: Vorgabe | null
    /**
     * Gemerkte Linie ab der Grundstellung: die Züge auf dem Brett und alles, was nach
     * einem Zurücknehmen noch davor lag. So weiß "vor", wohin es geht.
     */
    linie?: string[]
  }

  let { beiAenderung, nachZug, vorgabe = null, linie = $bindable([]) }: Props = $props()

  let brett = $state.raw<Brett | null>(null)

  function beginntMit(ganz: string[], anfang: string[]): boolean {
    return anfang.length <= ganz.length && anfang.every((san, i) => ganz[i] === san)
  }

  // Das Brett wird einmal beim Einhängen erzeugt. untrack verhindert, dass der Zustand,
  // den der Konstruktor über beiAenderung liest, das Brett später neu anlegen lässt.
  function brettAnlegen(element: HTMLElement) {
    brett = untrack(() => new Brett(element, {
      beiAenderung: (b) => {
        const verlauf = b.partie.history()
        // Weicht die Stellung von der gemerkten Linie ab, beginnt eine neue
        if (!b.vomStart) linie = []
        else if (!beginntMit(linie, verlauf)) linie = verlauf
        beiAenderung?.(b.partie.fen(), verlauf)
      },
      nachZug: (zug) => nachZug?.(zug.san),
    }))
  }

  // Eine neue Vorgabe aus der Analyse auf das Brett übertragen
  $effect(() => {
    if (!brett || !vorgabe) return
    brett.setzeFen(vorgabe.fen)
    brett.setzeOrientierung(vorgabe.orientierung)
    brett.zeigePfeile(vorgabe.pfeile)
  })

  /** Steuerung von außen, etwa über die Knöpfe unter dem Brett oder das Training */
  export function zurueck() {
    brett?.zurueck()
  }
  /** Grundstellung und frischer Anfang: die gemerkte Linie wird vergessen */
  export function neu() {
    brett?.neu()
    linie = []
  }
  export function drehen() {
    brett?.drehen()
  }
  export function sperren(gesperrt: boolean) {
    brett?.sperren(gesperrt)
  }
  export function zeigePfeile(pfeile: Pfeil[]) {
    brett?.zeigePfeile(pfeile)
  }
  /** Hinweis: markiert nur die Zielfelder eines Zugs, null entfernt die Markierung */
  export function zeigeZielfelder(san: string | null) {
    brett?.zeigeZielfelder(san)
  }
  /** Spielt eine Linie vor, mit `fortsetzen` nur die Züge nach der Stellung auf dem Brett */
  export function spieleLinie(linie: string[], orientierung: 'white' | 'black', fortsetzen = false): Promise<boolean> {
    return brett?.spieleLinie(linie, orientierung, 300, fortsetzen) ?? Promise.resolve(false)
  }
  /**
   * Stellt eine Linie auf. `weiter` ist eine längere Linie, etwa die ganze Partie,
   * durch die man danach mit "vor" weiterklicken kann.
   */
  export function setzeLinie(neu: string[], orientierung?: 'white' | 'black', weiter?: string[]) {
    brett?.setzeLinie(neu, orientierung)
    if (weiter && beginntMit(weiter, neu)) linie = [...weiter]
  }
  /** nächster Zug der gemerkten Linie, falls es einen gibt */
  export function gemerkterZug(): string | undefined {
    if (!brett?.vomStart) return undefined
    return linie[brett.partie.history().length]
  }
  /** springt an den Anfang der gemerkten Linie */
  export function zumAnfang() {
    if (brett && !brett.istGesperrt && brett.vomStart) brett.setzeLinie([])
  }
  /** springt ans Ende der gemerkten Linie */
  export function zumEnde() {
    if (brett && !brett.istGesperrt && brett.vomStart) brett.setzeLinie(linie)
  }
  /** Spielt einen Zug, falls er legal ist und das Brett frei, etwa aus dem Explorer */
  export function spieleZug(san: string): boolean {
    return brett?.spieleZugWennMoeglich(san) ?? false
  }
  /** Blauer Pfeil für den besten Zug der Engine */
  export function zeigeEnginePfeil(uci: string | null, fen: string) {
    brett?.zeigeEnginePfeil(uci, fen)
  }
  export function abbrechen() {
    brett?.abbrechen()
  }
</script>

<div class="rahmen">
  <div class="brett" {@attach brettAnlegen}></div>
</div>

<style>
  .rahmen {
    width: 100%;
    aspect-ratio: 1;
    padding: 6px;
    border-radius: 10px;
    background: linear-gradient(145deg, var(--flaeche-hover), var(--flaeche));
    box-shadow: var(--schatten);
  }
  .brett {
    width: 100%;
    height: 100%;
  }
</style>

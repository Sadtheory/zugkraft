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
  import { Brett } from '../board/brett'

  interface Props {
    /** wird nach jeder Änderung mit der neuen FEN und den Zügen in SAN aufgerufen */
    beiAenderung?: (fen: string, verlauf: string[]) => void
    /** wird nur nach Zügen des Nutzers aufgerufen, mit dem Zug in SAN */
    nachZug?: (san: string) => void
    /** neue Vorgabe setzt Stellung, Blickrichtung und Pfeile */
    vorgabe?: Vorgabe | null
  }

  let { beiAenderung, nachZug, vorgabe = null }: Props = $props()

  let brett = $state.raw<Brett | null>(null)

  // Das Brett wird einmal beim Einhängen erzeugt
  function brettAnlegen(element: HTMLElement) {
    brett = new Brett(element, {
      beiAenderung: (b) => beiAenderung?.(b.partie.fen(), b.partie.history()),
      nachZug: (zug) => nachZug?.(zug.san),
    })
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
  export function neu() {
    brett?.neu()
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
  export function spieleLinie(linie: string[], orientierung: 'white' | 'black'): Promise<boolean> {
    return brett?.spieleLinie(linie, orientierung) ?? Promise.resolve(false)
  }
  export function setzeLinie(linie: string[], orientierung?: 'white' | 'black') {
    brett?.setzeLinie(linie, orientierung)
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
    background: linear-gradient(145deg, #2a3142, #161a23);
    box-shadow: var(--schatten);
  }
  .brett {
    width: 100%;
    height: 100%;
  }
</style>

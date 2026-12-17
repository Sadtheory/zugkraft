<!--
  Schachbrett als Svelte-Komponente, eine dünne Hülle um die Klasse Brett
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts" module>
  /** Eine Stellung, die von außen auf das Brett gesetzt wird, etwa aus der Analyse */
  export interface Vorgabe {
    fen: string
    orientierung: 'white' | 'black'
    pfeile: { san: string; farbe: 'green' | 'red' }[]
  }
</script>

<script lang="ts">
  import { Brett } from '../board/brett'

  interface Props {
    /** wird nach jeder Änderung mit der neuen FEN und den Zügen in SAN aufgerufen */
    beiAenderung?: (fen: string, verlauf: string[]) => void
    /** neue Vorgabe setzt Stellung, Blickrichtung und Pfeile */
    vorgabe?: Vorgabe | null
  }

  let { beiAenderung, vorgabe = null }: Props = $props()

  let brett = $state.raw<Brett | null>(null)

  // Das Brett wird einmal beim Einhängen erzeugt
  function brettAnlegen(element: HTMLElement) {
    brett = new Brett(element, {
      beiAenderung: (b) => beiAenderung?.(b.partie.fen(), b.partie.history()),
    })
  }

  // Eine neue Vorgabe aus der Analyse auf das Brett übertragen
  $effect(() => {
    if (!brett || !vorgabe) return
    brett.setzeFen(vorgabe.fen)
    brett.setzeOrientierung(vorgabe.orientierung)
    brett.zeigePfeile(vorgabe.pfeile)
  })

  /** Steuerung von außen, etwa über die Knöpfe unter dem Brett */
  export function zurueck() {
    brett?.zurueck()
  }
  export function neu() {
    brett?.neu()
  }
  export function drehen() {
    brett?.drehen()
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

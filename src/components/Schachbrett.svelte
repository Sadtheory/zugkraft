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
  import type { Move } from 'chess.js'
  import { Brett } from '../board/brett'

  interface Props {
    /** wird nach jedem Zug mit dem Zug und der neuen FEN aufgerufen */
    nachZug?: (zug: Move, fen: string) => void
    /** neue Vorgabe setzt Stellung, Blickrichtung und Pfeile */
    vorgabe?: Vorgabe | null
  }

  let { nachZug, vorgabe = null }: Props = $props()

  let brett = $state.raw<Brett | null>(null)

  // Das Brett wird einmal beim Einhängen erzeugt
  function brettAnlegen(element: HTMLElement) {
    brett = new Brett(element, {
      nachZug: (zug, b) => nachZug?.(zug, b.partie.fen()),
    })
  }

  // Eine neue Vorgabe aus der Analyse auf das Brett übertragen
  $effect(() => {
    if (!brett || !vorgabe) return
    brett.setzeFen(vorgabe.fen)
    brett.setzeOrientierung(vorgabe.orientierung)
    brett.zeigePfeile(vorgabe.pfeile)
  })
</script>

<div class="brett" {@attach brettAnlegen}></div>

<style>
  .brett {
    width: min(90vw, 560px);
    aspect-ratio: 1;
  }
</style>

<!--
  Schachbrett als Svelte-Komponente, eine dünne Hülle um die Klasse Brett
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import type { Move } from 'chess.js'
  import { Brett } from '../board/brett'

  interface Props {
    orientierung?: 'white' | 'black'
    /** wird nach jedem Zug mit dem Zug und der neuen FEN aufgerufen */
    nachZug?: (zug: Move, fen: string) => void
  }

  let { orientierung = 'white', nachZug }: Props = $props()

  // Das Brett wird einmal beim Einhängen erzeugt
  function brettAnlegen(element: HTMLElement) {
    new Brett(element, {
      orientierung,
      nachZug: (zug, brett) => nachZug?.(zug, brett.partie.fen()),
    })
  }
</script>

<div class="brett" {@attach brettAnlegen}></div>

<style>
  .brett {
    width: min(90vw, 560px);
    aspect-ratio: 1;
  }
</style>

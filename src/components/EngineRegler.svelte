<!--
  Regler zum Ein- und Ausschalten von Stockfish
  KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
-->
<script lang="ts">
  import { t } from '../sprache/sprache.svelte'
  import { engine } from '../engine/stockfish.svelte'
</script>

<label class="regler" title={t('Stockfish 19 rechnet lokal in deinem Browser', 'Stockfish 19 runs locally in your browser')}>
  <input
    type="checkbox"
    role="switch"
    checked={engine.an}
    onchange={(e) => engine.schalten((e.currentTarget as HTMLInputElement).checked)}
  />
  <span class="schiene" aria-hidden="true"><span class="knopf"></span></span>
  <span class="name">Stockfish</span>
</label>

<style>
  .regler {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
    user-select: none;
    color: var(--text-leise);
    font-size: var(--schrift-text);
  }
  input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }
  .schiene {
    position: relative;
    width: 34px;
    height: 20px;
    border-radius: 999px;
    background: var(--rand);
    transition: background 0.15s;
  }
  .knopf {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--text-leise);
    transition:
      transform 0.15s,
      background 0.15s;
  }
  input:checked + .schiene {
    background: var(--akzent);
  }
  input:checked + .schiene .knopf {
    transform: translateX(14px);
    background: var(--auf-akzent);
  }
  input:focus-visible + .schiene {
    outline: 2px solid var(--akzent);
    outline-offset: 2px;
  }
  input:checked ~ .name {
    color: var(--text);
  }
</style>

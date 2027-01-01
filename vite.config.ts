// Vite-Konfiguration mit Svelte
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

/**
 * GitHub Pages schickt keine eigenen Header. Deshalb steht die Schutzregel aus serve.json
 * auch in der Seite selbst. frame-ancestors gilt nur als Header, den Ersatz dafür enthält
 * src/main.ts. Nur im Build, weil der Dev-Server Inline-Skripte und einen WebSocket braucht.
 */
function schutzregel(): Plugin {
  return {
    name: 'schutzregel',
    apply: 'build',
    transformIndexHtml() {
      const { headers } = JSON.parse(readFileSync(new URL('./serve.json', import.meta.url), 'utf8'))
      const wert = (key: string): string => headers[0].headers.find((h: { key: string }) => h.key === key).value
      const regel = wert('Content-Security-Policy').replace(/;\s*frame-ancestors [^;]*/, '')
      return [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: regel }, injectTo: 'head-prepend' },
        { tag: 'meta', attrs: { name: 'referrer', content: wert('Referrer-Policy') }, injectTo: 'head-prepend' },
      ]
    },
  }
}

export default defineConfig({
  // Relativ, damit die Seite unter jeder Adresse läuft, auch unter <name>.github.io/zugkraft/
  base: './',
  plugins: [svelte(), schutzregel()],
})

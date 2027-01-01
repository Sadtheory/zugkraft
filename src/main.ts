// Einstieg der App: hängt die Svelte-Oberfläche in die Seite ein
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { mount } from 'svelte'
import './style.css'
import App from './App.svelte'
import { serviceWorkerAnmelden } from './pwa/installation.svelte'

const ziel = document.getElementById('app')!
if (window.top !== window.self) {
  // Fremde Seiten sollen Zugkraft nicht einbetten und Klicks abfangen. GitHub Pages kann
  // das nicht per Header verbieten, deshalb startet die App in einem Rahmen gar nicht.
  const link = document.createElement('a')
  link.href = location.href
  link.target = '_blank'
  link.rel = 'noopener'
  link.textContent = 'Zugkraft'
  ziel.append(link)
} else {
  mount(App, { target: ziel })
  serviceWorkerAnmelden()
}

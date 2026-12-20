// Einstieg der App: hängt die Svelte-Oberfläche in die Seite ein
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import { mount } from 'svelte'
import './style.css'
import App from './App.svelte'
import { serviceWorkerAnmelden } from './pwa/installation.svelte'

const app = mount(App, { target: document.getElementById('app')! })
serviceWorkerAnmelden()

export default app

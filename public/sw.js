// Service Worker: Zugkraft startet und trainiert auch ohne Internet
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// - Die Seite selbst kommt immer zuerst frisch vom Server, offline aus dem Speicher.
//   So sieht man nach einem Update sofort die neue Version.
// - Dateien mit Hash im Namen (assets) und die Engine ändern sich nie und kommen
//   aus dem Speicher, sobald sie einmal geladen wurden.
// - Anfragen an Lichess laufen unverändert am Service Worker vorbei.

const SEITE = 'zugkraft-seite-v1'
const DATEIEN = 'zugkraft-dateien-v1'
const HOECHSTENS = 60
const GRUNDAUSSTATTUNG = ['/', '/farbwelt.js', '/manifest.webmanifest', '/icon.svg', '/icon-192.png']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(SEITE)
      .then((c) => c.addAll(GRUNDAUSSTATTUNG))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  // Speicher älterer Versionen dieses Service Workers aufräumen
  e.waitUntil(
    caches
      .keys()
      .then((namen) => Promise.all(namen.filter((n) => n !== SEITE && n !== DATEIEN).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})

/** Hält den Dateispeicher klein: Nach vielen Updates fliegen die ältesten Dateien raus */
async function aufraeumen() {
  const c = await caches.open(DATEIEN)
  const schluessel = await c.keys()
  for (const s of schluessel.slice(0, Math.max(0, schluessel.length - HOECHSTENS))) await c.delete(s)
}

async function seiteHolen(anfrage) {
  try {
    const antwort = await fetch(anfrage)
    if (antwort.ok) {
      const kopie = antwort.clone()
      void caches.open(SEITE).then((c) => c.put('/', kopie))
    }
    return antwort
  } catch {
    return (await caches.match('/')) ?? Response.error()
  }
}

async function dateiHolen(anfrage) {
  const gespeichert = await caches.match(anfrage)
  if (gespeichert) return gespeichert
  const antwort = await fetch(anfrage)
  if (antwort.ok) {
    const kopie = antwort.clone()
    void caches
      .open(DATEIEN)
      .then((c) => c.put(anfrage, kopie))
      .then(aufraeumen)
  }
  return antwort
}

self.addEventListener('fetch', (e) => {
  const anfrage = e.request
  if (anfrage.method !== 'GET') return
  const url = new URL(anfrage.url)
  if (url.origin !== self.location.origin) return
  if (anfrage.mode === 'navigate') {
    e.respondWith(seiteHolen(anfrage))
  } else if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/engine/')) {
    e.respondWith(dateiHolen(anfrage))
  } else if (GRUNDAUSSTATTUNG.includes(url.pathname) || url.pathname.endsWith('.png')) {
    e.respondWith(caches.match(anfrage).then((g) => g ?? fetch(anfrage)))
  }
})

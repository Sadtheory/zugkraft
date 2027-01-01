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
// Volle Adressen ab dem Ordner der App, etwa https://name.github.io/zugkraft/
const WURZEL = self.registration.scope
const GRUNDAUSSTATTUNG = ['', 'farbwelt.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png'].map((d) => WURZEL + d)

/** Sucht nur im eigenen Speicher, unter derselben Adresse können weitere Projekte liegen */
const gespeichert = async (name, anfrage) => (await caches.open(name)).match(anfrage)

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(SEITE)
      .then((c) => c.addAll(GRUNDAUSSTATTUNG))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  // Speicher älterer Versionen aufräumen, aber nur die von Zugkraft
  e.waitUntil(
    caches
      .keys()
      .then((namen) => Promise.all(namen.filter((n) => n.startsWith('zugkraft-') && n !== SEITE && n !== DATEIEN).map((n) => caches.delete(n))))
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
    // no-cache: GitHub Pages erlaubt dem Browser sonst zehn Minuten lang den alten Stand
    const antwort = await fetch(anfrage.url, { cache: 'no-cache' })
    if (antwort.ok) {
      const kopie = antwort.clone()
      void caches.open(SEITE).then((c) => c.put(WURZEL, kopie))
    }
    return antwort
  } catch {
    return (await gespeichert(SEITE, WURZEL)) ?? Response.error()
  }
}

async function dateiHolen(anfrage) {
  const bekannt = await gespeichert(DATEIEN, anfrage)
  if (bekannt) return bekannt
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
  if (!url.href.startsWith(WURZEL)) return
  const adresse = url.origin + url.pathname
  if (anfrage.mode === 'navigate') {
    e.respondWith(seiteHolen(anfrage))
  } else if (adresse.startsWith(WURZEL + 'assets/') || adresse.startsWith(WURZEL + 'engine/')) {
    e.respondWith(dateiHolen(anfrage))
  } else if (GRUNDAUSSTATTUNG.includes(adresse) || url.pathname.endsWith('.png')) {
    e.respondWith(gespeichert(SEITE, anfrage).then((g) => g ?? fetch(anfrage)))
  }
})

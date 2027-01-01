// Zugkraft als App: Service Worker anmelden und das Installieren anbieten
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)
//
// Chrome, Edge und Android melden mit "beforeinstallprompt", dass sich die Seite als
// App installieren lässt. Erst dann zeigt Zugkraft den Knopf. Safari kennt das nicht,
// dort geht es über "Teilen" und "Zum Home-Bildschirm".

interface InstallAufforderung extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

class Installation {
  /** Der Browser bietet das Installieren an */
  moeglich = $state(false)
  private aufforderung: InstallAufforderung | null = null

  constructor() {
    if (typeof window === 'undefined') return
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault()
      this.aufforderung = e as InstallAufforderung
      this.moeglich = true
    })
    window.addEventListener('appinstalled', () => {
      this.aufforderung = null
      this.moeglich = false
    })
  }

  async installieren(): Promise<void> {
    const a = this.aufforderung
    if (!a) return
    await a.prompt()
    await a.userChoice
    this.aufforderung = null
    this.moeglich = false
  }
}

export const installation = new Installation()

/** Meldet den Service Worker an, nur im fertigen Build. Im Dev-Server würde er stören. */
export function serviceWorkerAnmelden(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // ohne Service Worker läuft Zugkraft weiter, nur nicht offline
    })
  })
}

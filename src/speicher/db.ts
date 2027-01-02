// Lokaler Speicher in IndexedDB für Repertoires, Lernkarten und abgefragte Theorie
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import type { Lernkarte, Mappe, Repertoire } from '../repertoire/typen'
import type { TheorieStellung } from '../analyse/theorie'

const DB_NAME = 'zugkraft'
// Version 2: Ablage "theorie" als Zwischenspeicher für den Opening Explorer
// Version 3: Ablage "mappen" für die Ordner der Bibliothek
const DB_VERSION = 3

type Ablage = 'repertoires' | 'mappen' | 'karten' | 'theorie'

let verbindung: Promise<IDBDatabase> | null = null

function oeffnen(): Promise<IDBDatabase> {
  verbindung ??= new Promise((aufloesen, ablehnen) => {
    const anfrage = indexedDB.open(DB_NAME, DB_VERSION)
    anfrage.onupgradeneeded = () => {
      const db = anfrage.result
      if (!db.objectStoreNames.contains('repertoires')) {
        db.createObjectStore('repertoires', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('mappen')) {
        db.createObjectStore('mappen', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('karten')) {
        const karten = db.createObjectStore('karten', { keyPath: 'id' })
        karten.createIndex('repertoireId', 'repertoireId')
      }
      if (!db.objectStoreNames.contains('theorie')) {
        db.createObjectStore('theorie', { keyPath: 'stellung' })
      }
    }
    anfrage.onsuccess = () => aufloesen(anfrage.result)
    anfrage.onerror = () => ablehnen(anfrage.error)
  })
  return verbindung
}

/** Sagt anderen offenen Tabs, dass sich Karten oder Bibliothek geändert haben */
const kanal = typeof window !== 'undefined' && 'BroadcastChannel' in window ? new BroadcastChannel('zugkraft-speicher') : null

/** Ruft `melden` auf, wenn ein anderer Tab Karten, Repertoires oder Ordner gespeichert hat */
export function beiAenderungInAnderemTab(melden: () => void): void {
  kanal?.addEventListener('message', melden)
}

async function transaktion<T>(
  ablage: Ablage,
  modus: IDBTransactionMode,
  aktion: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await oeffnen()
  return new Promise((aufloesen, ablehnen) => {
    const tx = db.transaction(ablage, modus)
    const anfrage = aktion(tx.objectStore(ablage))
    tx.oncomplete = () => {
      if (modus === 'readwrite' && ablage !== 'theorie') kanal?.postMessage(null)
      aufloesen(anfrage ? anfrage.result : undefined)
    }
    tx.onerror = () => ablehnen(tx.error)
  })
}

export async function repertoireSpeichern(rep: Repertoire): Promise<void> {
  await transaktion('repertoires', 'readwrite', (s) => s.put(rep))
}

export async function alleRepertoires(): Promise<Repertoire[]> {
  return (await transaktion<Repertoire[]>('repertoires', 'readonly', (s) => s.getAll())) ?? []
}

export async function repertoireLoeschen(id: string): Promise<void> {
  await transaktion('repertoires', 'readwrite', (s) => s.delete(id))
}

export async function mappeSpeichern(mappe: Mappe): Promise<void> {
  await transaktion('mappen', 'readwrite', (s) => s.put(mappe))
}

export async function alleMappen(): Promise<Mappe[]> {
  return (await transaktion<Mappe[]>('mappen', 'readonly', (s) => s.getAll())) ?? []
}

export async function mappeLoeschen(id: string): Promise<void> {
  await transaktion('mappen', 'readwrite', (s) => s.delete(id))
}

export async function kartenSpeichern(karten: Lernkarte[]): Promise<void> {
  await transaktion('karten', 'readwrite', (s) => {
    karten.forEach((k) => s.put(k))
  })
}

/** IndexedDB speichert Datumswerte als Date, nach JSON-Import können es Strings sein */
function mitDatum(k: Lernkarte): Lernkarte {
  return {
    ...k,
    fsrs: { ...k.fsrs, due: new Date(k.fsrs.due), last_review: k.fsrs.last_review && new Date(k.fsrs.last_review) },
  }
}

export async function alleKarten(): Promise<Lernkarte[]> {
  return ((await transaktion<Lernkarte[]>('karten', 'readonly', (s) => s.getAll())) ?? []).map(mitDatum)
}

/** Ordner, Repertoires und Karten in einem Zug, damit sie zueinander passen */
export async function gesamterStand(): Promise<{ mappen: Mappe[]; repertoires: Repertoire[]; karten: Lernkarte[] }> {
  const db = await oeffnen()
  return new Promise((aufloesen, ablehnen) => {
    const tx = db.transaction(['mappen', 'repertoires', 'karten'], 'readonly')
    const mappen = tx.objectStore('mappen').getAll() as IDBRequest<Mappe[]>
    const repertoires = tx.objectStore('repertoires').getAll() as IDBRequest<Repertoire[]>
    const karten = tx.objectStore('karten').getAll() as IDBRequest<Lernkarte[]>
    tx.oncomplete = () => aufloesen({ mappen: mappen.result, repertoires: repertoires.result, karten: karten.result.map(mitDatum) })
    tx.onerror = () => ablehnen(tx.error)
  })
}

export async function karteLoeschen(id: string): Promise<void> {
  await transaktion('karten', 'readwrite', (s) => s.delete(id))
}

/** Löscht mehrere Karten in einer Transaktion */
export async function kartenLoeschen(ids: string[]): Promise<void> {
  await transaktion('karten', 'readwrite', (s) => {
    ids.forEach((id) => s.delete(id))
  })
}

/** Liest eine zwischengespeicherte Explorer-Antwort für eine gekürzte FEN */
export async function theorieLesen(stellung: string): Promise<TheorieStellung | undefined> {
  return transaktion<TheorieStellung>('theorie', 'readonly', (s) => s.get(stellung))
}

export async function theorieSchreiben(eintrag: TheorieStellung): Promise<void> {
  await transaktion('theorie', 'readwrite', (s) => s.put(eintrag))
}

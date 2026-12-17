// Lokaler Speicher in IndexedDB für Repertoires und Lernkarten
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import type { Lernkarte, Repertoire } from '../repertoire/typen'

const DB_NAME = 'zugkraft'
const DB_VERSION = 1

type Ablage = 'repertoires' | 'karten'

function oeffnen(): Promise<IDBDatabase> {
  return new Promise((aufloesen, ablehnen) => {
    const anfrage = indexedDB.open(DB_NAME, DB_VERSION)
    anfrage.onupgradeneeded = () => {
      const db = anfrage.result
      if (!db.objectStoreNames.contains('repertoires')) {
        db.createObjectStore('repertoires', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('karten')) {
        const karten = db.createObjectStore('karten', { keyPath: 'id' })
        karten.createIndex('repertoireId', 'repertoireId')
      }
    }
    anfrage.onsuccess = () => aufloesen(anfrage.result)
    anfrage.onerror = () => ablehnen(anfrage.error)
  })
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
    tx.oncomplete = () => aufloesen(anfrage ? anfrage.result : undefined)
    tx.onerror = () => ablehnen(tx.error)
  })
}

export async function repertoireSpeichern(rep: Repertoire): Promise<void> {
  await transaktion('repertoires', 'readwrite', (s) => s.put(rep))
}

export async function alleRepertoires(): Promise<Repertoire[]> {
  return (await transaktion<Repertoire[]>('repertoires', 'readonly', (s) => s.getAll())) ?? []
}

export async function kartenSpeichern(karten: Lernkarte[]): Promise<void> {
  await transaktion('karten', 'readwrite', (s) => {
    karten.forEach((k) => s.put(k))
  })
}

export async function alleKarten(): Promise<Lernkarte[]> {
  const karten = (await transaktion<Lernkarte[]>('karten', 'readonly', (s) => s.getAll())) ?? []
  // IndexedDB speichert Datumswerte als Date, nach JSON-Import können es Strings sein
  return karten.map((k) => ({
    ...k,
    fsrs: { ...k.fsrs, due: new Date(k.fsrs.due), last_review: k.fsrs.last_review && new Date(k.fsrs.last_review) },
  }))
}

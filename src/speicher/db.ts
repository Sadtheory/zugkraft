// Lokaler Speicher in IndexedDB für Repertoires, Lernkarten und abgefragte Theorie
// KI-Hinweis: erstellt mit Unterstützung von Claude Opus 5.5 (Anthropic)

import type { Lernkarte, Repertoire } from '../repertoire/typen'
import type { TheorieStellung } from '../analyse/theorie'

const DB_NAME = 'zugkraft'
// Version 2: Ablage "theorie" als Zwischenspeicher für den Opening Explorer
const DB_VERSION = 2

type Ablage = 'repertoires' | 'karten' | 'theorie'

let verbindung: Promise<IDBDatabase> | null = null

function oeffnen(): Promise<IDBDatabase> {
  verbindung ??= new Promise((aufloesen, ablehnen) => {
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
      if (!db.objectStoreNames.contains('theorie')) {
        db.createObjectStore('theorie', { keyPath: 'stellung' })
      }
    }
    anfrage.onsuccess = () => aufloesen(anfrage.result)
    anfrage.onerror = () => ablehnen(anfrage.error)
  })
  return verbindung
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

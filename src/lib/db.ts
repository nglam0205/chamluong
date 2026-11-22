import type { Settings, Shift, ShiftTemplate } from '../types'
import { DEFAULT_TEMPLATES } from './templates'

const DB_NAME = 'chamcong-manager'
const DB_VERSION = 2
const SHIFTS = 'shifts'
const SETTINGS = 'settings'
const TEMPLATES = 'templates'
const SETTINGS_KEY = 'main'

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(SHIFTS)) {
        const store = db.createObjectStore(SHIFTS, { keyPath: 'id' })
        store.createIndex('date', 'date', { unique: false })
        store.createIndex('type', 'type', { unique: false })
      }
      if (!db.objectStoreNames.contains(SETTINGS)) {
        db.createObjectStore(SETTINGS, { keyPath: 'key' })
      }
      if (!db.objectStoreNames.contains(TEMPLATES)) {
        const store = db.createObjectStore(TEMPLATES, { keyPath: 'id' })
        for (const template of DEFAULT_TEMPLATES) store.put(template)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Không mở được IndexedDB'))
    request.onblocked = () => reject(new Error('IndexedDB đang bị khóa bởi tab khác'))
  })
  return dbPromise
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Lỗi IndexedDB'))
    tx.onabort = () => reject(tx.error ?? new Error('Giao dịch IndexedDB bị hủy'))
  })
}

export async function listShifts(): Promise<Shift[]> {
  const db = await openDb()
  const tx = db.transaction(SHIFTS, 'readonly')
  const request = tx.objectStore(SHIFTS).getAll()
  const rows = await new Promise<Shift[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as Shift[])
    request.onerror = () => reject(request.error)
  })
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
}

export async function putShift(shift: Shift): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(SHIFTS, 'readwrite')
  tx.objectStore(SHIFTS).put(shift)
  await txDone(tx)
}

export async function deleteShift(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(SHIFTS, 'readwrite')
  tx.objectStore(SHIFTS).delete(id)
  await txDone(tx)
}

export async function putShifts(shifts: Shift[]): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(SHIFTS, 'readwrite')
  const store = tx.objectStore(SHIFTS)
  for (const shift of shifts) store.put(shift)
  await txDone(tx)
}

export async function applyShiftChanges(
  shifts: Shift[],
  deleteIds: string[],
): Promise<void> {
  if (shifts.length === 0 && deleteIds.length === 0) return
  const db = await openDb()
  const tx = db.transaction(SHIFTS, 'readwrite')
  const store = tx.objectStore(SHIFTS)
  for (const id of deleteIds) store.delete(id)
  for (const shift of shifts) store.put(shift)
  await txDone(tx)
}

export async function loadSettings(): Promise<Settings | undefined> {
  const db = await openDb()
  const tx = db.transaction(SETTINGS, 'readonly')
  const request = tx.objectStore(SETTINGS).get(SETTINGS_KEY)
  const record = await new Promise<{ key: string; value: Settings } | undefined>(
    (resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    },
  )
  return record?.value
}

export async function saveSettings(settings: Settings): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(SETTINGS, 'readwrite')
  tx.objectStore(SETTINGS).put({ key: SETTINGS_KEY, value: settings })
  await txDone(tx)
}

export async function clearShifts(): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(SHIFTS, 'readwrite')
  tx.objectStore(SHIFTS).clear()
  await txDone(tx)
}

export async function listTemplates(): Promise<ShiftTemplate[]> {
  const db = await openDb()
  const tx = db.transaction(TEMPLATES, 'readonly')
  const request = tx.objectStore(TEMPLATES).getAll()
  const rows = await new Promise<ShiftTemplate[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as ShiftTemplate[])
    request.onerror = () => reject(request.error)
  })
  return rows.sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name))
}

export async function putTemplate(template: ShiftTemplate): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(TEMPLATES, 'readwrite')
  tx.objectStore(TEMPLATES).put(template)
  await txDone(tx)
}

export async function deleteTemplate(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(TEMPLATES, 'readwrite')
  tx.objectStore(TEMPLATES).delete(id)
  await txDone(tx)
}

export async function putTemplates(templates: ShiftTemplate[]): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(TEMPLATES, 'readwrite')
  const store = tx.objectStore(TEMPLATES)
  for (const template of templates) store.put(template)
  await txDone(tx)
}

export async function replaceData(
  shifts: Shift[],
  settings: Settings,
  templates?: ShiftTemplate[] | null,
): Promise<void> {
  const db = await openDb()
  const stores = templates ? [SHIFTS, SETTINGS, TEMPLATES] : [SHIFTS, SETTINGS]
  const tx = db.transaction(stores, 'readwrite')
  const shiftStore = tx.objectStore(SHIFTS)
  shiftStore.clear()
  for (const shift of shifts) shiftStore.put(shift)
  tx.objectStore(SETTINGS).put({ key: SETTINGS_KEY, value: settings })
  if (templates) {
    const templateStore = tx.objectStore(TEMPLATES)
    templateStore.clear()
    for (const template of templates) templateStore.put(template)
  }
  await txDone(tx)
}

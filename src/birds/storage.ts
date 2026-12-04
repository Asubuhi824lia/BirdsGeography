import type { AlternativeName, BirdCard, BirdDraft, BirdImage, BirdSummary, RangeView } from './types'

interface StoredImage {
  id: string
  dataUrl: string
}

interface StoredBird {
  id: string
  latinName: string
  latinEtymology?: string
  russianName: string
  russianEtymology?: string
  orderLatin?: string
  orderRussian?: string
  familyLatin?: string
  familyRussian?: string
  alternativeNames: unknown[]
  images: StoredImage[]
  rangeRegionIds: string[]
  rangeDescription: string
  rangeView?: RangeView | null
  createdAt: number
  updatedAt: number
}

const STORAGE_KEY = 'birds-geography.cards'
const LEGACY_DB = 'birds-geography'

export interface BirdList {
  cards: BirdSummary[]
  localCount: number
}

export function mergeCards(local: BirdCard[], catalog: BirdCard[]): BirdCard[] {
  const localIds = new Set(local.map((bird) => bird.id))
  return [...local, ...catalog.filter((bird) => !localIds.has(bird.id))].sort(
    (a, b) => b.createdAt - a.createdAt || a.latinName.localeCompare(b.latinName, 'ru'),
  )
}

/** Карточки вне localStorage. Заполнится, когда появится API. */
export async function listCatalogBirds(): Promise<BirdCard[]> {
  return []
}

export async function loadBirdList(): Promise<BirdList> {
  await ensureStorage()
  const local = await Promise.all(readStored().map(toCard))
  const catalog = await listCatalogBirds()
  const cards = mergeCards(local, catalog).map(toSummary)
  return { cards, localCount: local.length }
}

export async function getBird(id: string): Promise<BirdCard | null> {
  await ensureStorage()
  const stored = readStored().find((bird) => bird.id === id)
  if (stored) return toCard(stored)
  const catalog = await listCatalogBirds()
  return catalog.find((bird) => bird.id === id) ?? null
}

export async function saveBird(draft: BirdDraft): Promise<void> {
  await ensureStorage()
  const stored = readStored()
  const existing = stored.find((bird) => bird.id === draft.id)
  const now = Date.now()
  const record: StoredBird = {
    id: draft.id,
    latinName: draft.latinName,
    latinEtymology: draft.latinEtymology,
    russianName: draft.russianName,
    russianEtymology: draft.russianEtymology,
    orderLatin: draft.orderLatin,
    orderRussian: draft.orderRussian,
    familyLatin: draft.familyLatin,
    familyRussian: draft.familyRussian,
    alternativeNames: draft.alternativeNames,
    images: await Promise.all(
      draft.images.map(async (image) => ({ id: image.id, dataUrl: await blobToDataUrl(image.blob) })),
    ),
    rangeRegionIds: draft.rangeRegionIds,
    rangeDescription: draft.rangeDescription,
    rangeView: draft.rangeView ?? null,
    createdAt: existing?.createdAt ?? draft.createdAt ?? now,
    updatedAt: now,
  }
  const next = existing ? stored.map((bird) => (bird.id === draft.id ? record : bird)) : [...stored, record]
  writeStored(next)
}

export async function deleteBird(id: string): Promise<void> {
  await ensureStorage()
  writeStored(readStored().filter((bird) => bird.id !== id))
}

export function localCardsJson(): string {
  return JSON.stringify(readStored(), null, 2)
}

export function clearLocalCards(): void {
  localStorage.setItem(STORAGE_KEY, '[]')
}

async function ensureStorage(): Promise<void> {
  if (localStorage.getItem(STORAGE_KEY) !== null) return
  const migrated = await readLegacyCards()
  localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated))
}

function readStored(): StoredBird[] {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return []
  const parsed: unknown = JSON.parse(raw)
  if (!Array.isArray(parsed)) throw new Error('Не удалось прочитать сохранённые карточки.')
  return parsed.filter(isStoredBird)
}

function writeStored(birds: StoredBird[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(birds))
  } catch {
    throw new Error('Не хватает места в памяти браузера для карточек и изображений.')
  }
}

function isStoredBird(value: unknown): value is StoredBird {
  if (!value || typeof value !== 'object') return false
  const bird = value as Partial<StoredBird>
  return (
    typeof bird.id === 'string' &&
    typeof bird.latinName === 'string' &&
    typeof bird.russianName === 'string' &&
    Array.isArray(bird.alternativeNames) &&
    Array.isArray(bird.images) &&
    Array.isArray(bird.rangeRegionIds) &&
    typeof bird.rangeDescription === 'string' &&
    typeof bird.createdAt === 'number' &&
    typeof bird.updatedAt === 'number'
  )
}

async function toCard(bird: StoredBird): Promise<BirdCard> {
  const images: BirdImage[] = []
  for (const image of bird.images) {
    if (typeof image.dataUrl !== 'string' || !image.dataUrl.startsWith('data:')) continue
    images.push({ id: image.id, blob: await dataUrlToBlob(image.dataUrl) })
  }
  return {
    id: bird.id,
    latinName: bird.latinName,
    latinEtymology: readText(bird.latinEtymology),
    russianName: bird.russianName,
    russianEtymology: readText(bird.russianEtymology),
    orderLatin: readText(bird.orderLatin),
    orderRussian: readText(bird.orderRussian),
    familyLatin: readText(bird.familyLatin),
    familyRussian: readText(bird.familyRussian),
    alternativeNames: bird.alternativeNames.flatMap((item) => {
      const name = readAlternative(item)
      return name ? [name] : []
    }),
    images,
    rangeRegionIds: bird.rangeRegionIds.filter((id) => typeof id === 'string'),
    rangeDescription: bird.rangeDescription,
    rangeView: readRangeView(bird.rangeView),
    createdAt: bird.createdAt,
    updatedAt: bird.updatedAt,
  }
}

function readText(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function readAlternative(value: unknown): AlternativeName | null {
  if (typeof value === 'string') {
    const name = value.trim()
    return name ? { name, etymology: '' } : null
  }
  if (!value || typeof value !== 'object') return null
  const item = value as { name?: unknown; etymology?: unknown }
  if (typeof item.name !== 'string') return null
  const name = item.name.trim()
  if (!name) return null
  return { name, etymology: readText(item.etymology) }
}

function readRangeView(value: unknown): RangeView | null {
  if (!value || typeof value !== 'object') return null
  const view = value as Partial<RangeView>
  if (typeof view.k !== 'number' || typeof view.lon !== 'number' || typeof view.lat !== 'number') return null
  if (![view.k, view.lon, view.lat].every(Number.isFinite)) return null
  return { k: view.k, lon: view.lon, lat: view.lat }
}

function toSummary(bird: BirdCard): BirdSummary {
  return {
    id: bird.id,
    latinName: bird.latinName,
    latinEtymology: bird.latinEtymology,
    russianName: bird.russianName,
    russianEtymology: bird.russianEtymology,
    orderLatin: bird.orderLatin,
    orderRussian: bird.orderRussian,
    familyLatin: bird.familyLatin,
    familyRussian: bird.familyRussian,
    alternativeNames: bird.alternativeNames,
    rangeRegionIds: bird.rangeRegionIds,
    rangeDescription: bird.rangeDescription,
    rangeView: bird.rangeView,
    createdAt: bird.createdAt,
    updatedAt: bird.updatedAt,
    images: bird.images.map((image) => image.blob),
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl)
  return response.blob()
}

async function readLegacyCards(): Promise<StoredBird[]> {
  try {
    if (!indexedDB.databases) return []
    const known = await indexedDB.databases()
    if (!known.some((entry) => entry.name === LEGACY_DB)) return []
    const db = await openLegacy()
    if (!db) return []
    const records = await legacyRequest<LegacyBird[]>(db.transaction('birds', 'readonly').objectStore('birds').getAll())
    const cards: StoredBird[] = []
    for (const record of records) {
      const images: StoredImage[] = []
      for (const imageId of record.imageIds ?? []) {
        const image = await legacyRequest<LegacyImage | undefined>(
          db.transaction('images', 'readonly').objectStore('images').get(imageId),
        )
        if (!image?.blob) continue
        images.push({ id: image.id, dataUrl: await blobToDataUrl(image.blob) })
      }
      cards.push({
        id: record.id,
        latinName: record.latinName,
        russianName: record.russianName,
        alternativeNames: record.alternativeNames ?? [],
        images,
        rangeRegionIds: record.rangeRegionIds ?? [],
        rangeDescription: record.rangeDescription ?? '',
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      })
    }
    db.close()
    return cards
  } catch {
    return []
  }
}

interface LegacyBird {
  id: string
  latinName: string
  russianName: string
  alternativeNames?: string[]
  imageIds?: string[]
  rangeRegionIds?: string[]
  rangeDescription?: string
  createdAt: number
  updatedAt: number
}

interface LegacyImage {
  id: string
  blob: Blob
}

function openLegacy(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    const request = indexedDB.open(LEGACY_DB)
    request.onsuccess = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('birds') || !db.objectStoreNames.contains('images')) {
        db.close()
        resolve(null)
        return
      }
      resolve(db)
    }
    request.onerror = () => resolve(null)
  })
}

function legacyRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

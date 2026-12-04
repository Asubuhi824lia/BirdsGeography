import type { BirdCard, BirdDraft, BirdImage, BirdSummary } from './types'

interface BirdRecord {
  id: string
  latinName: string
  russianName: string
  alternativeNames: string[]
  imageIds: string[]
  rangeRegionIds: string[]
  rangeDescription: string
  createdAt: number
  updatedAt: number
}

interface ImageRecord {
  id: string
  blob: Blob
}

const DB_NAME = 'birds-geography'
const DB_VERSION = 1

let opening: Promise<IDBDatabase> | null = null

function openDb() {
  if (opening) return opening
  opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('birds')) db.createObjectStore('birds', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('images')) db.createObjectStore('images', { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      opening = null
      reject(request.error)
    }
  })
  return opening
}

function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function listBirds(): Promise<BirdSummary[]> {
  const db = await openDb()
  const tx = db.transaction(['birds', 'images'], 'readonly')
  const birds = await request(tx.objectStore('birds').getAll() as IDBRequest<BirdRecord[]>)
  const summaries = await Promise.all(
    birds.map(async (bird) => {
      const coverId = bird.imageIds[0]
      let cover: Blob | null = null
      if (coverId) {
        const image = await request(tx.objectStore('images').get(coverId) as IDBRequest<ImageRecord | undefined>)
        cover = image?.blob ?? null
      }
      return {
        id: bird.id,
        latinName: bird.latinName,
        russianName: bird.russianName,
        updatedAt: bird.updatedAt,
        cover,
      }
    }),
  )
  await done(tx)
  summaries.sort((a, b) => b.updatedAt - a.updatedAt)
  return summaries
}

export async function getBird(id: string): Promise<BirdCard | null> {
  const db = await openDb()
  const tx = db.transaction(['birds', 'images'], 'readonly')
  const record = await request(tx.objectStore('birds').get(id) as IDBRequest<BirdRecord | undefined>)
  if (!record) {
    await done(tx)
    return null
  }
  const images: BirdImage[] = []
  for (const imageId of record.imageIds) {
    const image = await request(tx.objectStore('images').get(imageId) as IDBRequest<ImageRecord | undefined>)
    if (image) images.push({ id: image.id, blob: image.blob })
  }
  await done(tx)
  return { ...record, images }
}

export async function saveBird(draft: BirdDraft): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(['birds', 'images'], 'readwrite')
  const birds = tx.objectStore('birds')
  const images = tx.objectStore('images')
  const existing = await request(birds.get(draft.id) as IDBRequest<BirdRecord | undefined>)
  const nextIds = draft.images.map((image) => image.id)
  const previousIds = existing?.imageIds ?? []
  for (const imageId of previousIds) {
    if (!nextIds.includes(imageId)) images.delete(imageId)
  }
  for (const image of draft.images) images.put({ id: image.id, blob: image.blob } satisfies ImageRecord)
  const now = Date.now()
  const record: BirdRecord = {
    id: draft.id,
    latinName: draft.latinName,
    russianName: draft.russianName,
    alternativeNames: draft.alternativeNames,
    imageIds: nextIds,
    rangeRegionIds: draft.rangeRegionIds,
    rangeDescription: draft.rangeDescription,
    createdAt: existing?.createdAt ?? draft.createdAt ?? now,
    updatedAt: now,
  }
  birds.put(record)
  await done(tx)
}

export async function deleteBird(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(['birds', 'images'], 'readwrite')
  const existing = await request(tx.objectStore('birds').get(id) as IDBRequest<BirdRecord | undefined>)
  if (existing) {
    for (const imageId of existing.imageIds) tx.objectStore('images').delete(imageId)
    tx.objectStore('birds').delete(id)
  }
  await done(tx)
}

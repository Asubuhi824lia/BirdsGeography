import type { BirdSummary } from './types'

export interface BirdSet {
  id: string
  theme: string
  birdIds: string[]
  createdAt: number
  updatedAt: number
  matchNames?: Record<string, string>
}

export interface SetMember {
  bird: BirdSummary
  color: string
}

const STORAGE_KEY = 'birds-geography.sets'

const SPECIES_COLORS = [
  '#c24e1d',
  '#0f6e64',
  '#5d3f96',
  '#1d6ca8',
  '#b8860b',
  '#2f7d32',
  '#a33b6b',
  '#3d6b8a',
  '#8a5a2b',
  '#4e6a2e',
]

export function speciesColor(index: number) {
  return SPECIES_COLORS[index % SPECIES_COLORS.length] ?? '#c24e1d'
}

export function speciesCountLabel(count: number) {
  const mod10 = count % 10
  const mod100 = count % 100
  const word =
    mod10 === 1 && mod100 !== 11
      ? 'вид'
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
        ? 'вида'
        : 'видов'
  return `${count} ${word}`
}

export function membersOf(set: BirdSet, birds: BirdSummary[]): SetMember[] {
  const byId = new Map(birds.map((bird) => [bird.id, bird]))
  return set.birdIds.flatMap((id, index) => {
    const bird = byId.get(id)
    if (!bird) return []
    return [{ bird, color: speciesColor(index) }]
  })
}

export function loadSets(): BirdSet[] {
  return readSets().sort((a, b) => b.createdAt - a.createdAt || a.theme.localeCompare(b.theme, 'ru'))
}

export function saveSet(draft: { id: string; theme: string; birdIds: string[] }): void {
  const stored = readSets()
  const existing = stored.find((set) => set.id === draft.id)
  const now = Date.now()
  const record: BirdSet = {
    id: draft.id,
    theme: draft.theme,
    birdIds: draft.birdIds,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    ...(existing?.matchNames ? { matchNames: existing.matchNames } : {}),
  }
  const next = existing ? stored.map((set) => (set.id === draft.id ? record : set)) : [...stored, record]
  writeSets(next)
}

export function deleteSet(id: string): void {
  writeSets(readSets().filter((set) => set.id !== id))
}

export function saveMatchNames(id: string, matchNames: Record<string, string>): void {
  const stored = readSets()
  if (!stored.some((set) => set.id === id)) return
  const kept = Object.fromEntries(Object.entries(matchNames).filter((entry) => entry[1]))
  writeSets(
    stored.map((set) => {
      if (set.id !== id) return set
      const next = { ...set }
      if (Object.keys(kept).length > 0) next.matchNames = kept
      else delete next.matchNames
      return next
    }),
  )
}

function readSets(): BirdSet[] {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return []
  const parsed: unknown = JSON.parse(raw)
  if (!Array.isArray(parsed)) throw new Error('Не удалось прочитать сохранённые подборки.')
  return parsed.flatMap((item) => {
    if (!isStoredSet(item)) return []
    const matchNames = matchNamesOf(item)
    return [matchNames ? { ...item, matchNames } : item]
  })
}

function matchNamesOf(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw = (value as { matchNames?: unknown }).matchNames
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const names: Record<string, string> = {}
  for (const [key, item] of Object.entries(raw)) {
    if (typeof item === 'string' && item) names[key] = item
  }
  return Object.keys(names).length > 0 ? names : undefined
}

function writeSets(sets: BirdSet[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sets))
}

function isStoredSet(value: unknown): value is BirdSet {
  if (!value || typeof value !== 'object') return false
  const set = value as Partial<BirdSet>
  return (
    typeof set.id === 'string' &&
    typeof set.theme === 'string' &&
    Array.isArray(set.birdIds) &&
    set.birdIds.every((id) => typeof id === 'string') &&
    typeof set.createdAt === 'number' &&
    typeof set.updatedAt === 'number'
  )
}

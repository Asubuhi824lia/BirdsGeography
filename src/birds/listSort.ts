import { birdTitle } from './types'
import type { BirdSummary } from './types'

export type SpeciesMode = 'date' | 'name' | 'places' | 'alts'
export type SortDirection = 'asc' | 'desc'
export type LatinPlace = 'mixed' | 'first' | 'last'
export type SpeciesScope = 'shared' | 'separate'
export type OrderMode = 'name' | 'count'

export interface SpeciesSort {
  mode: SpeciesMode
  direction: SortDirection
  latin: LatinPlace
}

export const defaultSpeciesSort: SpeciesSort = {
  mode: 'date',
  direction: 'desc',
  latin: 'mixed',
}

export function hasRussianName(bird: BirdSummary) {
  return bird.russianName.trim().length > 0
}

function plain(value: string) {
  return value.replaceAll('\u0301', '')
}

function byText(a: string, b: string) {
  return plain(a).localeCompare(plain(b), 'ru', { sensitivity: 'base' })
}

function speciesDiff(a: BirdSummary, b: BirdSummary, mode: SpeciesMode) {
  if (mode === 'date') return a.createdAt - b.createdAt
  if (mode === 'name') return byText(birdTitle(a), birdTitle(b))
  if (mode === 'places') return a.rangeRegionIds.length - b.rangeRegionIds.length
  return a.alternativeNames.length - b.alternativeNames.length
}

export function sortBirds(cards: BirdSummary[], sort: SpeciesSort) {
  const sign = sort.direction === 'asc' ? 1 : -1
  const compare = (a: BirdSummary, b: BirdSummary) => {
    const diff = speciesDiff(a, b, sort.mode) || byText(birdTitle(a), birdTitle(b)) || a.id.localeCompare(b.id)
    return diff * sign
  }
  const latinOnly = cards.filter((bird) => !hasRussianName(bird))
  if (sort.latin === 'mixed' || latinOnly.length === 0 || latinOnly.length === cards.length) {
    return [...cards].sort(compare)
  }
  const named = cards.filter((bird) => hasRussianName(bird)).sort(compare)
  const latin = latinOnly.sort(compare)
  return sort.latin === 'first' ? [...latin, ...named] : [...named, ...latin]
}

export function sortOrders<T extends { russian: string; latin: string; count: number }>(
  sections: T[],
  mode: OrderMode,
  direction: SortDirection,
) {
  const sign = direction === 'asc' ? 1 : -1
  return [...sections].sort((a, b) => {
    const diff =
      mode === 'count' ? a.count - b.count : byText(a.russian || a.latin, b.russian || b.latin)
    if (diff !== 0) return diff * sign
    return byText(a.russian || a.latin, b.russian || b.latin)
  })
}

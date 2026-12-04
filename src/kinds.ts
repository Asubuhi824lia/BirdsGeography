export type RegionKind = 'continent' | 'country' | 'place'

export interface PoliticalRegion {
  id: string
  name: string
  kind: 'continent' | 'country'
  countryIds: string[]
}

export interface PlaceRegion {
  id: string
  name: string
  kind: 'place'
  ring: [number, number][]
}

export type Region = PoliticalRegion | PlaceRegion

export const SECTION_TITLE: Record<RegionKind, string> = {
  continent: 'Континенты',
  country: 'Страны',
  place: 'Географические места',
}

export function kindRank(kind: RegionKind): number {
  if (kind === 'country') return 0
  if (kind === 'place') return 1
  return 2
}

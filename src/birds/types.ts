export interface RangeView {
  k: number
  lon: number
  lat: number
}

export interface BirdImage {
  id: string
  blob: Blob
}

export interface BirdCard {
  id: string
  latinName: string
  russianName: string
  alternativeNames: string[]
  images: BirdImage[]
  rangeRegionIds: string[]
  rangeDescription: string
  rangeView: RangeView | null
  createdAt: number
  updatedAt: number
}

export interface BirdDraft {
  id: string
  latinName: string
  russianName: string
  alternativeNames: string[]
  images: BirdImage[]
  rangeRegionIds: string[]
  rangeDescription: string
  rangeView?: RangeView | null
  createdAt?: number
}

export interface BirdSummary {
  id: string
  latinName: string
  russianName: string
  alternativeNames: string[]
  rangeRegionIds: string[]
  rangeView: RangeView | null
  createdAt: number
  updatedAt: number
  cover: Blob | null
}

export function birdTitle(bird: { latinName: string; russianName: string }) {
  return bird.russianName.trim() || bird.latinName.trim()
}

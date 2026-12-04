export interface RangeView {
  k: number
  lon: number
  lat: number
}

export interface BirdImage {
  id: string
  blob: Blob
}

export interface AlternativeName {
  name: string
  etymology: string
}

export interface BirdCard {
  id: string
  latinName: string
  latinEtymology: string
  russianName: string
  russianEtymology: string
  orderLatin: string
  orderRussian: string
  familyLatin: string
  familyRussian: string
  alternativeNames: AlternativeName[]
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
  latinEtymology: string
  russianName: string
  russianEtymology: string
  orderLatin: string
  orderRussian: string
  familyLatin: string
  familyRussian: string
  alternativeNames: AlternativeName[]
  images: BirdImage[]
  rangeRegionIds: string[]
  rangeDescription: string
  rangeView?: RangeView | null
  createdAt?: number
}

export interface BirdSummary {
  id: string
  latinName: string
  latinEtymology: string
  russianName: string
  russianEtymology: string
  orderLatin: string
  orderRussian: string
  familyLatin: string
  familyRussian: string
  alternativeNames: AlternativeName[]
  rangeRegionIds: string[]
  rangeDescription: string
  rangeView: RangeView | null
  createdAt: number
  updatedAt: number
  images: Blob[]
}

export function birdTitle(bird: { latinName: string; russianName: string }) {
  return bird.russianName.trim() || bird.latinName.trim()
}

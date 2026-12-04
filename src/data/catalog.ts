import { CONTINENTS } from './continents'
import { PLACES } from './places'
import { countryRegions } from './world'
import type { Region } from '../kinds'

export { CONTINENTS, PLACES, countryRegions }

export const regionById = new Map<string, Region>(
  [...CONTINENTS, ...countryRegions, ...PLACES].map((region) => [region.id, region]),
)

export function regionsByIds(ids: string[]): Region[] {
  return ids.flatMap((id) => {
    const region = regionById.get(id)
    return region ? [region] : []
  })
}

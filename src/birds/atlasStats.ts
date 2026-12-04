import { regionById } from '../data/catalog'
import type { RegionKind } from '../kinds'

export interface SpeciesStats {
  byRegion: Map<string, number>
  byKind: Record<RegionKind, number>
}

export function speciesStats(birds: Array<{ rangeRegionIds: string[] }>): SpeciesStats {
  const byRegion = new Map<string, number>()
  const byKind: Record<RegionKind, number> = { continent: 0, country: 0, place: 0 }
  for (const bird of birds) {
    const seen = new Set<string>()
    const kinds = new Set<RegionKind>()
    for (const id of bird.rangeRegionIds) {
      if (seen.has(id)) continue
      const region = regionById.get(id)
      if (!region) continue
      seen.add(id)
      kinds.add(region.kind)
      byRegion.set(id, (byRegion.get(id) ?? 0) + 1)
    }
    for (const kind of kinds) byKind[kind] += 1
  }
  return { byRegion, byKind }
}

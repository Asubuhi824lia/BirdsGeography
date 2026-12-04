import { geoEqualEarth, geoPath } from 'd3-geo'
import { useMemo } from 'react'
import type { RangeView } from '../birds/types'
import { inContinent } from '../data/continents'
import { regionsByIds } from '../data/catalog'
import { PLACES } from '../data/places'
import { landPieces } from '../data/world'
import { kindRank, type PoliticalRegion, type RegionKind } from '../kinds'
import { fitToRegions, viewToTransform } from '../mapFrame'

const WIDTH = 360
const HEIGHT = 270
const THUMB_INSET = { left: 12, right: 12, top: 12, bottom: 12 }

const projection = geoEqualEarth().fitExtent(
  [
    [6, 6],
    [WIDTH - 6, HEIGHT - 6],
  ],
  { type: 'Sphere' },
)
const path = geoPath(projection)
const sphere = path({ type: 'Sphere' }) ?? ''
const lands = landPieces.flatMap((piece) => {
  const d = path(piece.geometry)
  if (!d) return []
  return [{ key: piece.key, countryId: piece.countryId, lon: piece.lon, lat: piece.lat, d }]
})
const places = PLACES.flatMap((place) => {
  const d = path({ type: 'Polygon', coordinates: [place.ring] })
  if (!d) return []
  return [{ id: place.id, d }]
})

function paintKinds(selectedIds: string[]) {
  const selected = regionsByIds(selectedIds)
  const countries = selected.filter((region): region is PoliticalRegion => region.kind === 'country')
  const continents = selected.filter((region): region is PoliticalRegion => region.kind === 'continent')
  const kinds = new Map<string, RegionKind>()
  for (const piece of lands) {
    if (!piece.countryId) continue
    const labels: { name: string; kind: RegionKind }[] = []
    for (const region of countries) {
      if (!region.countryIds.includes(piece.countryId)) continue
      labels.push({ name: region.name, kind: region.kind })
    }
    for (const region of continents) {
      if (!region.countryIds.includes(piece.countryId)) continue
      if (!inContinent(region.id, piece.lon, piece.lat)) continue
      labels.push({ name: region.name, kind: region.kind })
    }
    labels.sort((a, b) => kindRank(a.kind) - kindRank(b.kind) || a.name.localeCompare(b.name, 'ru'))
    const primary = labels[0]
    if (primary) kinds.set(piece.key, primary.kind)
  }
  return { selected, kinds }
}

export function RangeThumb({
  regionIds,
  view,
  layers,
  crop = 'slice',
}: {
  regionIds: string[]
  view: RangeView | null
  layers?: { regionIds: string[]; color: string }[]
  crop?: 'slice' | 'meet'
}) {
  const drawn = useMemo(() => {
    if (layers && layers.length > 0) {
      const fills = new Map<string, string>()
      const placeFills = new Map<string, string>()
      for (const layer of layers) {
        const painted = paintKinds(layer.regionIds)
        for (const key of painted.kinds.keys()) {
          if (!fills.has(key)) fills.set(key, layer.color)
        }
        for (const region of painted.selected) {
          if (region.kind === 'place' && !placeFills.has(region.id)) placeFills.set(region.id, layer.color)
        }
      }
      const selected = regionsByIds(layers.flatMap((layer) => layer.regionIds))
      const frame = view
        ? viewToTransform(projection, view, WIDTH, HEIGHT)
        : fitToRegions(projection, selected, WIDTH, HEIGHT, THUMB_INSET)
      return {
        frame,
        kinds: new Map<string, RegionKind>(),
        fills,
        places: places.flatMap((place) => {
          const fill = placeFills.get(place.id)
          if (!fill) return []
          return [{ id: place.id, d: place.d, fill }]
        }),
      }
    }
    const { selected, kinds } = paintKinds(regionIds)
    const frame = view
      ? viewToTransform(projection, view, WIDTH, HEIGHT)
      : fitToRegions(projection, selected, WIDTH, HEIGHT, THUMB_INSET)
    const chosen = new Set(selected.flatMap((region) => (region.kind === 'place' ? [region.id] : [])))
    return {
      frame,
      kinds,
      fills: null as Map<string, string> | null,
      places: places.flatMap((place) => (chosen.has(place.id) ? [{ id: place.id, d: place.d, fill: '' }] : [])),
    }
  }, [layers, regionIds, view])

  return (
    <svg
      className="range-thumb"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio={crop === 'meet' ? 'xMidYMid meet' : 'xMidYMid slice'}
      aria-hidden="true"
    >
      <g transform={`translate(${drawn.frame.x} ${drawn.frame.y}) scale(${drawn.frame.k})`}>
        <path className="sphere" d={sphere} />
        {lands.map((piece) => {
          const fill = drawn.fills?.get(piece.key)
          const kind = drawn.kinds.get(piece.key)
          return (
            <path
              key={piece.key}
              d={piece.d}
              className={fill || kind ? `zone${fill ? '' : ` zone-${kind}`}` : 'land'}
              style={fill ? { fill } : undefined}
            />
          )
        })}
        {drawn.places.map((place) => (
          <path
            key={place.id}
            d={place.d}
            className="place-zone"
            style={place.fill ? { fill: place.fill, fillOpacity: 1 } : undefined}
          />
        ))}
      </g>
    </svg>
  )
}

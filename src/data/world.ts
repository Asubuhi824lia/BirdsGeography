import { geoCentroid } from 'd3-geo'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import { getName, numericToAlpha2, registerLocale } from 'i18n-iso-countries'
import ru from 'i18n-iso-countries/langs/ru.json'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import worldData from 'world-atlas/countries-110m.json'
import { CONTINENTS, inContinent } from './continents'
import type { PoliticalRegion } from '../kinds'

registerLocale(ru)

type WorldTopology = Topology<{ countries: GeometryCollection }>

const world = worldData as unknown as WorldTopology
const collection = feature(world, world.objects.countries) as FeatureCollection

const NAME_OVERRIDES: Record<string, string> = {
  '156': 'Китай',
  '408': 'КНДР',
  '643': 'Россия',
  '180': 'ДР Конго',
  '275': 'Палестина',
  '732': 'Западная Сахара',
  '260': 'Французские Южные территории',
  kosovo: 'Косово',
}

export interface LandPiece {
  key: string
  countryId: string | null
  lon: number
  lat: number
  geometry: Geometry
}

function countryIdFor(item: Feature): string | null {
  if (item.id != null) return String(item.id)
  const [lon, lat] = geoCentroid(item)
  if (lat > 40 && lon > 19 && lon < 23) return 'kosovo'
  if (lat > 34 && lat < 36.2 && lon > 32 && lon < 36) return '196'
  if (lat > 7 && lat < 12.5 && lon > 41 && lon < 50) return '706'
  return null
}

function russianName(countryId: string): string | null {
  const override = NAME_OVERRIDES[countryId]
  if (override) return override
  const alpha2 = numericToAlpha2(countryId)
  if (!alpha2) return null
  return getName(alpha2, 'ru') ?? null
}

function polygonsOf(geometry: Geometry): Geometry[] {
  if (geometry.type === 'Polygon') return [geometry]
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.map((coordinates) => ({ type: 'Polygon' as const, coordinates }))
  }
  return []
}

export const landPieces: LandPiece[] = collection.features.flatMap((item, index) => {
  if (!item.geometry) return []
  const countryId = countryIdFor(item)
  return polygonsOf(item.geometry).map((geometry, part) => {
    const [lon, lat] = geoCentroid(geometry)
    return {
      key: `${countryId ?? 'anon'}-${index}-${part}`,
      countryId,
      lon,
      lat,
      geometry,
    }
  })
})

const countryIds = [...new Set(landPieces.flatMap((piece) => (piece.countryId ? [piece.countryId] : [])))]

export const countryNameById = new Map<string, string>()

export const countryRegions: PoliticalRegion[] = countryIds.flatMap((countryId) => {
  const name = russianName(countryId)
  if (!name) return []
  countryNameById.set(countryId, name)
  return [
    {
      id: `country:${countryId}`,
      name,
      kind: 'country' as const,
      countryIds: [countryId],
    },
  ]
})

countryRegions.sort((a, b) => a.name.localeCompare(b.name, 'ru'))

if (import.meta.env.DEV) {
  const covered = new Set(CONTINENTS.flatMap((continent) => continent.countryIds))
  const missing = countryRegions.filter((country) => !covered.has(country.countryIds[0] ?? ''))
  if (missing.length > 0) {
    console.error(
      'Страны без континента:',
      missing.map((country) => `${country.countryIds[0]} ${country.name}`).join(', '),
    )
  }

  for (const country of countryRegions) {
    const countryId = country.countryIds[0]
    if (!countryId) continue
    const pieces = landPieces.filter((piece) => piece.countryId === countryId)
    for (const continent of CONTINENTS) {
      if (!continent.countryIds.includes(countryId)) continue
      const inside = pieces.some((piece) => inContinent(continent.id, piece.lon, piece.lat))
      if (!inside) {
        console.error(
          `Нет части внутри «${continent.name}»: ${country.name}`,
          pieces.map((piece) => `${piece.lon.toFixed(1)},${piece.lat.toFixed(1)}`),
        )
      }
    }
  }
}

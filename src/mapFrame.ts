import { geoPath } from 'd3-geo'
import type { GeoPath, GeoProjection } from 'd3-geo'
import type { RangeView } from './birds/types'
import { inContinent } from './data/continents'
import { landPieces } from './data/world'
import type { Region } from './kinds'

export const MIN_K = 1
export const MAX_K = 10

export interface MapTransform {
  k: number
  x: number
  y: number
}

export interface MapInset {
  left: number
  right: number
  top: number
  bottom: number
}

export const MAP_FIT_INSET: MapInset = { left: 20, right: 72, top: 52, bottom: 68 }

interface Bounds {
  x0: number
  y0: number
  x1: number
  y1: number
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function expandBounds(box: Bounds | null, next: [[number, number], [number, number]]): Bounds | null {
  const [[left, top], [right, bottom]] = next
  if (![left, top, right, bottom].every(Number.isFinite)) return box
  if (!box) return { x0: left, y0: top, x1: right, y1: bottom }
  return {
    x0: Math.min(box.x0, left),
    y0: Math.min(box.y0, top),
    x1: Math.max(box.x1, right),
    y1: Math.max(box.y1, bottom),
  }
}

export function selectionBounds(path: GeoPath, selected: Region[]): Bounds | null {
  let box: Bounds | null = null
  const countryIds = new Set<string>()

  for (const region of selected) {
    if (region.kind === 'place') {
      box = expandBounds(box, path.bounds({ type: 'Polygon', coordinates: [region.ring] }))
      continue
    }
    if (region.kind === 'country') {
      for (const id of region.countryIds) countryIds.add(id)
      continue
    }
    for (const piece of landPieces) {
      if (!piece.countryId || !region.countryIds.includes(piece.countryId)) continue
      if (!inContinent(region.id, piece.lon, piece.lat)) continue
      box = expandBounds(box, path.bounds(piece.geometry))
    }
  }

  if (countryIds.size > 0) {
    for (const piece of landPieces) {
      if (!piece.countryId || !countryIds.has(piece.countryId)) continue
      box = expandBounds(box, path.bounds(piece.geometry))
    }
  }

  return box
}

export function fitToRegions(
  projection: GeoProjection,
  selected: Region[],
  width: number,
  height: number,
  inset: MapInset = MAP_FIT_INSET,
): MapTransform {
  const box = selectionBounds(geoPath(projection), selected)
  if (!box || width < 2 || height < 2) return { k: 1, x: 0, y: 0 }
  const boxWidth = Math.max(box.x1 - box.x0, 1)
  const boxHeight = Math.max(box.y1 - box.y0, 1)
  const roomWidth = width - inset.left - inset.right
  const roomHeight = height - inset.top - inset.bottom
  if (roomWidth < 8 || roomHeight < 8) return { k: 1, x: 0, y: 0 }
  const raw = Math.min(roomWidth / boxWidth, roomHeight / boxHeight)
  if (raw <= MIN_K) return { k: 1, x: 0, y: 0 }
  const k = Math.min(raw, MAX_K)
  const centerX = (box.x0 + box.x1) / 2
  const centerY = (box.y0 + box.y1) / 2
  return {
    k,
    x: inset.left + roomWidth / 2 - centerX * k,
    y: inset.top + roomHeight / 2 - centerY * k,
  }
}

export function regionFullyVisible(box: Bounds, view: MapTransform, width: number, height: number) {
  const left = box.x0 * view.k + view.x
  const top = box.y0 * view.k + view.y
  const right = box.x1 * view.k + view.x
  const bottom = box.y1 * view.k + view.y
  return left >= -1 && top >= -1 && right <= width + 1 && bottom <= height + 1
}

export function viewToTransform(projection: GeoProjection, view: RangeView, width: number, height: number): MapTransform {
  const projected = projection([view.lon, view.lat])
  if (!projected || !Number.isFinite(projected[0]) || !Number.isFinite(projected[1])) return { k: 1, x: 0, y: 0 }
  const k = clamp(view.k, MIN_K, MAX_K)
  return {
    k,
    x: width / 2 - projected[0] * k,
    y: height / 2 - projected[1] * k,
  }
}

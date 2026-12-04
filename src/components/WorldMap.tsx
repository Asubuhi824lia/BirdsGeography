import { geoEqualEarth, geoGraticule, geoPath } from 'd3-geo'
import type { GeoPath } from 'd3-geo'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { inContinent } from '../data/continents'
import { PLACES } from '../data/places'
import { countryNameById, landPieces } from '../data/world'
import { speciesCountLabel } from '../birds/sets'
import type { RangeView } from '../birds/types'
import { kindRank, type PoliticalRegion, type Region, type RegionKind } from '../kinds'
import {
  MAX_K,
  MIN_K,
  clamp,
  fitToRegions,
  regionFullyVisible,
  selectionBounds,
  viewToTransform,
} from '../mapFrame'
import type { MapTransform } from '../mapFrame'

type Transform = MapTransform

interface TipLabel {
  id: string
  name: string
  kind: RegionKind
  color?: string
}

interface SpeciesMark {
  id: string
  name: string
  color: string
}

export interface MapSpecies {
  id: string
  name: string
  color: string
  regions: Region[]
}

interface Paint {
  kind: RegionKind
  labels: TipLabel[]
  species?: SpeciesMark[]
}

const EMPTY_MARKS = new Map<string, SpeciesMark[]>()

interface TipState {
  labels: TipLabel[]
  hint?: string
}

interface PreparedLand {
  key: string
  countryId: string | null
  d: string
}

interface PreparedPlace {
  id: string
  name: string
  d: string
}

function frameKeyFor(selectionKey: string, view: RangeView | null) {
  if (!view) return `${selectionKey}#auto`
  return `${selectionKey}#${view.k}:${view.lon}:${view.lat}`
}

function markerPoint(path: GeoPath, region: Region) {
  if (region.kind === 'place') {
    const geometry = { type: 'Polygon' as const, coordinates: [region.ring] }
    const [x, y] = path.centroid(geometry)
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    return { x, y, area: Math.abs(path.area(geometry)), name: region.name }
  }
  let best: { x: number; y: number; area: number; name: string } | null = null
  for (const piece of landPieces) {
    if (!piece.countryId || !region.countryIds.includes(piece.countryId)) continue
    if (region.kind === 'continent' && !inContinent(region.id, piece.lon, piece.lat)) continue
    const area = Math.abs(path.area(piece.geometry))
    if (!Number.isFinite(area) || (best && area <= best.area)) continue
    const [x, y] = path.centroid(piece.geometry)
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    best = { x, y, area, name: region.name }
  }
  return best
}

function anchorMarker(item: MapSpecies, path: GeoPath, transform: Transform, placesOnly: boolean) {
  let anchor: { x: number; y: number; area: number; name: string } | null = null
  let regionCount = 0
  for (const region of item.regions) {
    const point = markerPoint(path, region)
    if (!point) continue
    regionCount += 1
    if (anchor && point.area <= anchor.area) continue
    anchor = point
  }
  if (!anchor) return null
  const names = placesOnly ? [...new Set(item.regions.map((region) => region.name))] : [item.name]
  return {
    id: item.id,
    tip: {
      labels: names.map((name, index) => ({
        id: placesOnly ? `${item.id}:${index}` : item.id,
        name,
        kind: placesOnly ? ('place' as const) : ('country' as const),
        color: item.color,
      })),
      hint: placesOnly || regionCount !== 1 ? undefined : anchor.name,
    },
    x: anchor.x * transform.k + transform.x,
    y: anchor.y * transform.k + transform.y,
  }
}

function separateMarkers<T extends { x: number; y: number }>(markers: T[]) {
  const placed: { x: number; y: number }[] = []
  return markers.map((marker) => {
    let y = marker.y
    while (placed.some((point) => Math.hypot(point.x - marker.x, point.y - y) < 28)) y += 48
    placed.push({ x: marker.x, y })
    return { ...marker, y }
  })
}

function zoomAt(current: Transform, mx: number, my: number, factor: number): Transform {
  const next = clamp(current.k * factor, MIN_K, MAX_K)
  if (next <= MIN_K + 0.001) return { k: 1, x: 0, y: 0 }
  const ratio = next / current.k
  return {
    k: next,
    x: mx - ratio * (mx - current.x),
    y: my - ratio * (my - current.y),
  }
}

const LandLayer = memo(function LandLayer({
  lands,
  paint,
  hotKey,
  activeSpeciesIds,
  onEnter,
  onMove,
  onLeave,
  onPick,
}: {
  lands: PreparedLand[]
  paint: Map<string, Paint>
  hotKey: string | null
  activeSpeciesIds: string[]
  onEnter: (pieceKey: string, countryId: string, event: ReactPointerEvent<SVGPathElement>) => void
  onMove: (pieceKey: string, countryId: string, event: ReactPointerEvent<SVGPathElement>) => void
  onLeave: (countryId: string) => void
  onPick?: (marks: SpeciesMark[]) => void
}) {
  return lands.map((piece) => {
    const painted = paint.get(piece.key)
    const marks = painted?.species
    const lit = marks?.find((mark) => activeSpeciesIds.includes(mark.id))
    const quiet = Boolean(marks && activeSpeciesIds.length > 0 && !lit)
    const tone = lit?.color ?? marks?.[0]?.color
    const hot = Boolean(painted && piece.countryId && hotKey === piece.countryId)
    return (
      <path
        key={piece.key}
        d={piece.d}
        className={painted ? `zone${marks ? '' : ` zone-${painted.kind}`}${hot ? ' is-hot' : ''}${quiet ? ' is-quiet' : ''}` : 'land'}
        style={tone ? { fill: tone } : undefined}
        pointerEvents={painted ? 'auto' : 'none'}
        aria-label={painted ? [...new Set(painted.labels.map((label) => label.name))].join(', ') : undefined}
        aria-hidden={painted ? undefined : true}
        onPointerEnter={
          painted && piece.countryId
            ? (event) => onEnter(piece.key, piece.countryId as string, event)
            : undefined
        }
        onPointerMove={
          painted && piece.countryId
            ? (event) => onMove(piece.key, piece.countryId as string, event)
            : undefined
        }
        onPointerLeave={painted && piece.countryId ? () => onLeave(piece.countryId as string) : undefined}
        onClick={marks && onPick ? () => onPick(marks) : undefined}
      />
    )
  })
})

const PlaceLayer = memo(function PlaceLayer({
  places,
  marks,
  hotKey,
  activeSpeciesIds,
  onEnter,
  onMove,
  onLeave,
  onPick,
}: {
  places: PreparedPlace[]
  marks: Map<string, SpeciesMark[]>
  hotKey: string | null
  activeSpeciesIds: string[]
  onEnter: (placeId: string, name: string, event: ReactPointerEvent<SVGPathElement>) => void
  onMove: (placeId: string, event: ReactPointerEvent<SVGPathElement>) => void
  onLeave: (placeId: string) => void
  onPick?: (marks: SpeciesMark[]) => void
}) {
  return places.map((place) => {
    const painted = marks.get(place.id)
    const lit = painted?.find((mark) => activeSpeciesIds.includes(mark.id))
    const quiet = Boolean(painted && activeSpeciesIds.length > 0 && !lit)
    const tone = lit?.color ?? painted?.[0]?.color
    const hot = hotKey === place.id
    return (
      <path
        key={place.id}
        d={place.d}
        className={`place-zone${hot ? ' is-hot' : ''}${quiet ? ' is-quiet' : ''}`}
        style={tone ? { fill: tone, fillOpacity: 1 } : undefined}
        aria-label={[...new Set(painted?.map((mark) => mark.name) ?? [place.name])].join(', ') || place.name}
        onPointerEnter={(event) => onEnter(place.id, place.name, event)}
        onPointerMove={(event) => onMove(place.id, event)}
        onPointerLeave={() => onLeave(place.id)}
        onClick={painted && onPick ? () => onPick(painted) : undefined}
      />
    )
  })
})

function TipBody({ tip, regionCounts }: { tip: TipState; regionCounts?: ReadonlyMap<string, number> }) {
  return (
    <>
      {tip.labels.map((label) => {
        const count = regionCounts?.get(label.id) ?? 0
        return (
          <div className="tip-line" key={label.id}>
            <i
              className={label.color ? 'swatch' : `swatch swatch-${label.kind}`}
              style={label.color ? { background: label.color } : undefined}
            />
            <span>{label.name}</span>
            {count > 0 && (
              <span className="tip-count" title={speciesCountLabel(count)}>
                {count}
              </span>
            )}
          </div>
        )
      })}
      {tip.hint && <div className="tip-hint">{tip.hint}</div>}
    </>
  )
}

function AnchoredTip({
  marker,
  place,
  regionCounts,
}: {
  marker: { id: string; tip: TipState; x: number; y: number }
  place: (el: HTMLElement | null, x: number, y: number) => void
  regionCounts?: ReadonlyMap<string, number>
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    place(ref.current, marker.x, marker.y)
  }, [marker.tip, marker.x, marker.y, place])
  return (
    <div ref={ref} className="tip is-on" role="tooltip">
      <TipBody tip={marker.tip} regionCounts={regionCounts} />
    </div>
  )
}

export function WorldMap({
  selected,
  focusSelection = false,
  savedView = null,
  onSaveView,
  recallFrame = false,
  species,
  activeSpeciesIds = [],
  onSpeciesPoint,
  onSpeciesPick,
  labelMode = 'species',
  regionCounts,
}: {
  selected: Region[]
  focusSelection?: boolean
  savedView?: RangeView | null
  onSaveView?: (view: RangeView) => void
  recallFrame?: boolean
  species?: MapSpecies[]
  activeSpeciesIds?: string[]
  onSpeciesPoint?: (ids: string[]) => void
  onSpeciesPick?: (id: string) => void
  labelMode?: 'species' | 'place'
  regionCounts?: ReadonlyMap<string, number>
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const hotKeyRef = useRef<string | null>(null)
  const shownPieceRef = useRef<string | null>(null)
  const dragRef = useRef<{ moved: boolean } | null>(null)
  const skipClick = useRef(false)
  const framedKey = useRef<string | null>(null)
  const noteTransform = useRef<string | null>(null)
  const tipPos = useRef({ x: 0, y: 0 })

  const [size, setSize] = useState({ width: 0, height: 0 })
  const [transform, setTransform] = useState<Transform>({ k: 1, x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const [hotKey, setHotKey] = useState<string | null>(null)
  const [tip, setTip] = useState<TipState | null>(null)
  const [adoptError, setAdoptError] = useState('')
  const [adoptNote, setAdoptNote] = useState('')

  const paint = useMemo(() => {
    const next = new Map<string, Paint>()
    if (species) {
      for (const piece of landPieces) {
        if (!piece.countryId) continue
        const marks: SpeciesMark[] = []
        for (const item of species) {
          let hit = false
          for (const region of item.regions) {
            if (region.kind === 'place') continue
            if (!region.countryIds.includes(piece.countryId)) continue
            if (region.kind === 'continent' && !inContinent(region.id, piece.lon, piece.lat)) continue
            hit = true
            break
          }
          if (!hit || marks.some((mark) => mark.id === item.id)) continue
          const placeName = countryNameById.get(piece.countryId) || 'Место'
          marks.push({ id: item.id, name: labelMode === 'place' ? placeName : item.name, color: item.color })
        }
        if (marks.length === 0) continue
        const labels = marks.map((mark) => ({ id: mark.id, name: mark.name, kind: 'country' as const, color: mark.color }))
        labels.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
        next.set(piece.key, { kind: 'country', species: marks, labels })
      }
      return next
    }

    const countries = selected.filter(
      (region): region is PoliticalRegion => region.kind === 'country',
    )
    const continents = selected.filter(
      (region): region is PoliticalRegion => region.kind === 'continent',
    )

    for (const piece of landPieces) {
      if (!piece.countryId) continue
      const labels: TipLabel[] = []
      for (const region of countries) {
        if (!region.countryIds.includes(piece.countryId)) continue
        labels.push({ id: region.id, name: region.name, kind: region.kind })
      }
      for (const region of continents) {
        if (!region.countryIds.includes(piece.countryId)) continue
        if (!inContinent(region.id, piece.lon, piece.lat)) continue
        labels.push({ id: region.id, name: region.name, kind: region.kind })
      }
      if (labels.length === 0) continue
      labels.sort(
        (a, b) => kindRank(a.kind) - kindRank(b.kind) || a.name.localeCompare(b.name, 'ru'),
      )
      const primary = labels[0]
      if (!primary) continue
      next.set(piece.key, { kind: primary.kind, labels })
    }

    return next
  }, [labelMode, selected, species])

  const placeMarks = useMemo(() => {
    if (!species) return EMPTY_MARKS
    const next = new Map<string, SpeciesMark[]>()
    for (const item of species) {
      for (const region of item.regions) {
        if (region.kind !== 'place') continue
        const marks = next.get(region.id) ?? []
        if (marks.some((mark) => mark.id === item.id)) continue
        marks.push({ id: item.id, name: labelMode === 'place' ? region.name : item.name, color: item.color })
        next.set(region.id, marks)
      }
    }
    return next
  }, [labelMode, species])

  const prepared = useMemo(() => {
    if (size.width < 2 || size.height < 2) return null
    const projection = geoEqualEarth().fitExtent(
      [
        [8, 8],
        [size.width - 8, size.height - 8],
      ],
      { type: 'Sphere' },
    )
    const path = geoPath(projection)
    const lands: PreparedLand[] = []
    for (const piece of landPieces) {
      const d = path(piece.geometry)
      if (!d) continue
      lands.push({ key: piece.key, countryId: piece.countryId, d })
    }
    const places: PreparedPlace[] = []
    for (const place of PLACES) {
      const d = path({ type: 'Polygon', coordinates: [place.ring] })
      if (!d) continue
      places.push({ id: place.id, name: place.name, d })
    }
    return {
      projection,
      sphere: path({ type: 'Sphere' }) ?? '',
      graticule: path(geoGraticule().step([30, 30])()) ?? '',
      lands,
      places,
    }
  }, [size.height, size.width])

  const activePlaces = useMemo(() => {
    if (!prepared) return []
    const chosen = new Set(
      selected.flatMap((region) => (region.kind === 'place' ? [region.id] : [])),
    )
    return prepared.places.filter((place) => chosen.has(place.id))
  }, [prepared, selected])

  const anchoredMarkers = useMemo(() => {
    if (!species || !prepared || activeSpeciesIds.length === 0) return []
    const path = geoPath(prepared.projection)
    return activeSpeciesIds.flatMap((id) => {
      const item = species.find((entry) => entry.id === id)
      if (!item) return []
      const marker = anchorMarker(item, path, transform, labelMode === 'place')
      return marker ? [marker] : []
    })
  }, [activeSpeciesIds, labelMode, prepared, species, transform])

  const placeTip = useCallback((el: HTMLElement | null, x: number, y: number) => {
    const frame = frameRef.current
    if (!frame || !el) return
    const margin = 10
    const width = el.offsetWidth
    const height = el.offsetHeight
    const left = Math.min(frame.clientWidth - width - margin, Math.max(margin, x - width / 2))
    const above = y - height - 14
    const top = above < margin ? y + 16 : above
    el.style.left = `${left}px`
    el.style.top = `${top}px`
  }, [])

  const pointerIds = new Set(tip?.labels.map((label) => label.id) ?? [])
  const parkedMarkers = separateMarkers(anchoredMarkers.filter((marker) => !pointerIds.has(marker.id)))

  useLayoutEffect(() => {
    if (!tip) return
    placeTip(tipRef.current, tipPos.current.x, tipPos.current.y)
  }, [placeTip, tip])

  const clearTip = useCallback(() => {
    hotKeyRef.current = null
    shownPieceRef.current = null
    setHotKey(null)
    setTip(null)
    onSpeciesPoint?.([])
  }, [onSpeciesPoint])

  const localPoint = useCallback((event: ReactPointerEvent<SVGPathElement>) => {
    const frame = frameRef.current
    if (!frame) return { x: event.clientX, y: event.clientY }
    const bounds = frame.getBoundingClientRect()
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
  }, [])

  const showCountry = useCallback(
    (pieceKey: string, countryId: string, event: ReactPointerEvent<SVGPathElement>) => {
      if (dragRef.current?.moved) return
      const painted = paint.get(pieceKey)
      if (!painted) return
      const point = localPoint(event)
      tipPos.current = point
      const countryName = countryNameById.get(countryId)
      const hint =
        countryName && !painted.labels.some((label) => label.name === countryName)
          ? countryName
          : undefined
      if (shownPieceRef.current !== pieceKey) {
        shownPieceRef.current = pieceKey
        hotKeyRef.current = countryId
        setHotKey(countryId)
        setTip({ labels: painted.labels, hint })
        if (painted.species) onSpeciesPoint?.(painted.species.map((mark) => mark.id))
      } else {
        placeTip(tipRef.current, point.x, point.y)
      }
    },
    [localPoint, onSpeciesPoint, paint, placeTip],
  )

  const showPlace = useCallback(
    (placeId: string, name: string, event: ReactPointerEvent<SVGPathElement>) => {
      if (dragRef.current?.moved) return
      const point = localPoint(event)
      tipPos.current = point
      const painted = placeMarks.get(placeId)
      hotKeyRef.current = placeId
      setHotKey(placeId)
      setTip({
        labels: painted?.length
          ? painted.map((mark) => ({ id: mark.id, name: mark.name, kind: 'place' as const, color: mark.color }))
          : [{ id: placeId, name, kind: 'place' as const }],
        hint: labelMode === 'place' || !painted?.length ? undefined : name,
      })
      if (painted?.length) onSpeciesPoint?.(painted.map((mark) => mark.id))
    },
    [labelMode, localPoint, onSpeciesPoint, placeMarks],
  )

  const movePlace = useCallback(
    (placeId: string, event: ReactPointerEvent<SVGPathElement>) => {
      if (dragRef.current?.moved || hotKeyRef.current !== placeId) return
      const point = localPoint(event)
      tipPos.current = point
      placeTip(tipRef.current, point.x, point.y)
    },
    [localPoint, placeTip],
  )

  const hideCountry = useCallback((countryId: string) => {
    if (hotKeyRef.current !== countryId) return
    clearTip()
  }, [clearTip])

  const hidePlace = useCallback((placeId: string) => {
    if (hotKeyRef.current !== placeId) return
    clearTip()
  }, [clearTip])

  const selectionKey = selected.map((region) => region.id).join('\0')
  const frameKey = frameKeyFor(selectionKey, savedView)
  const transformKey = `${transform.k}|${transform.x}|${transform.y}`

  useLayoutEffect(() => {
    if (!focusSelection || !prepared) return
    if (framedKey.current === frameKey) return
    framedKey.current = frameKey
    const next = savedView
      ? viewToTransform(prepared.projection, savedView, size.width, size.height)
      : fitToRegions(prepared.projection, selected, size.width, size.height)
    setTransform((current) => (current.k === next.k && current.x === next.x && current.y === next.y ? current : next))
  }, [focusSelection, frameKey, prepared, savedView, selected, size.height, size.width])

  useEffect(() => {
    if (noteTransform.current === null || noteTransform.current === transformKey) return
    noteTransform.current = null
    setAdoptError('')
    setAdoptNote('')
  }, [transformKey])

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const measure = () => {
      const width = Math.round(frame.clientWidth)
      const height = Math.round(frame.clientHeight)
      setSize((current) => (current.width === width && current.height === height ? current : { width, height }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const bounds = frame.getBoundingClientRect()
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      setTransform((current) =>
        zoomAt(current, event.clientX - bounds.left, event.clientY - bounds.top, Math.exp(-delta * 0.0014)),
      )
    }
    frame.addEventListener('wheel', onWheel, { passive: false })
    return () => frame.removeEventListener('wheel', onWheel)
  }, [])

  function onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (event.button !== 0) return
    const start = {
      x: event.clientX,
      y: event.clientY,
      ox: transform.x,
      oy: transform.y,
      k: transform.k,
      moved: false,
    }
    dragRef.current = start
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x
      const dy = ev.clientY - start.y
      if (!start.moved && Math.hypot(dx, dy) < 4) return
      if (!start.moved) {
        start.moved = true
        setDragging(true)
        clearTip()
      }
      setTransform({ k: start.k, x: start.ox + dx, y: start.oy + dy })
    }
    const up = () => {
      skipClick.current = start.moved
      dragRef.current = null
      setDragging(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  function rememberTransformNote() {
    noteTransform.current = `${transform.k}|${transform.x}|${transform.y}`
  }

  function adoptView() {
    if (!prepared || !onSaveView) return
    const auto = fitToRegions(prepared.projection, selected, size.width, size.height)
    const box = selectionBounds(geoPath(prepared.projection), selected)
    const fullyVisible = !box || regionFullyVisible(box, transform, size.width, size.height)
    if (!fullyVisible && transform.k < auto.k - 0.01) {
      setAdoptNote('')
      setAdoptError('Не все указанные места видны полностью, а масштаб меньше автоматически подобранного.')
      rememberTransformNote()
      return
    }
    const invert = prepared.projection.invert
    const center = invert?.([
      (size.width / 2 - transform.x) / transform.k,
      (size.height / 2 - transform.y) / transform.k,
    ])
    if (!center || !Number.isFinite(center[0]) || !Number.isFinite(center[1])) {
      setAdoptNote('')
      setAdoptError('Не удалось запомнить этот масштаб.')
      rememberTransformNote()
      return
    }
    const view = { k: transform.k, lon: center[0], lat: center[1] }
    framedKey.current = frameKeyFor(selectionKey, view)
    setAdoptError('')
    setAdoptNote('Стартовый масштаб задан. Сохраните карточку, чтобы открывать её с ним.')
    rememberTransformNote()
    onSaveView(view)
  }

  function framedTransform() {
    if (!prepared) return null
    return savedView
      ? viewToTransform(prepared.projection, savedView, size.width, size.height)
      : fitToRegions(prepared.projection, selected, size.width, size.height)
  }

  function sameView(current: Transform, next: Transform) {
    return Math.abs(current.k - next.k) < 0.02 && Math.abs(current.x - next.x) < 1 && Math.abs(current.y - next.y) < 1
  }

  function restoreFrame() {
    const next = framedTransform()
    if (!next) return
    framedKey.current = frameKey
    setTransform(next)
  }

  const frameTarget = recallFrame ? framedTransform() : null

  function pickMarks(marks: SpeciesMark[]) {
    if (skipClick.current || !onSpeciesPick || marks.length === 0) return
    const chosen = marks.find((mark) => activeSpeciesIds.includes(mark.id)) ?? marks[0]
    if (chosen) onSpeciesPick(chosen.id)
  }

  function zoomBy(factor: number) {
    const frame = frameRef.current
    if (!frame) return
    setTransform((current) => zoomAt(current, frame.clientWidth / 2, frame.clientHeight / 2, factor))
  }

  return (
    <div ref={frameRef} className={dragging ? 'map-frame is-dragging' : 'map-frame'}>
      <p className="map-hint">Колесо — масштаб, перетаскивание — сдвиг</p>
      {onSaveView && (
        <div className="map-adopt">
          <button type="button" className="ghost-btn" onClick={adoptView}>
            Задать стартовый масштаб
          </button>
          {adoptError && <p className="map-adopt-error">{adoptError}</p>}
          {!adoptError && adoptNote && <p className="map-adopt-note">{adoptNote}</p>}
        </div>
      )}
      {prepared && (
        <svg
          className="map-svg"
          width={size.width}
          height={size.height}
          aria-label="Карта мира"
          onPointerDown={onPointerDown}
        >
          <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.k})`}>
            <path className="sphere" d={prepared.sphere} aria-hidden="true" />
            <path className="graticule" d={prepared.graticule} aria-hidden="true" />
            <LandLayer
              lands={prepared.lands}
              paint={paint}
              hotKey={hotKey}
              activeSpeciesIds={activeSpeciesIds}
              onEnter={showCountry}
              onMove={showCountry}
              onLeave={hideCountry}
              onPick={species ? pickMarks : undefined}
            />
            <PlaceLayer
              places={activePlaces}
              marks={placeMarks}
              hotKey={hotKey}
              activeSpeciesIds={activeSpeciesIds}
              onEnter={showPlace}
              onMove={movePlace}
              onLeave={hidePlace}
              onPick={species ? pickMarks : undefined}
            />
          </g>
        </svg>
      )}
      <div ref={tipRef} className={tip ? 'tip is-on' : 'tip'} role="tooltip">
        {tip && <TipBody tip={tip} regionCounts={regionCounts} />}
      </div>
      {parkedMarkers.map((marker) => (
        <AnchoredTip key={marker.id} marker={marker} place={placeTip} regionCounts={regionCounts} />
      ))}
      {!species && (
        <ul className="legend">
          <li>
            <i className="swatch swatch-continent" />
            Континенты
          </li>
          <li>
            <i className="swatch swatch-country" />
            Страны
          </li>
          <li>
            <i className="swatch swatch-place" />
            Места
          </li>
        </ul>
      )}
      <div className="map-controls">
        <MapButton label="Приблизить" onClick={() => zoomBy(1.4)} disabled={transform.k >= MAX_K - 0.01}>
          +
        </MapButton>
        <MapButton label="Отдалить" onClick={() => zoomBy(1 / 1.4)} disabled={transform.k <= MIN_K + 0.001}>
          −
        </MapButton>
        <MapButton
          label="Вернуть обзор мира"
          onClick={() => setTransform({ k: 1, x: 0, y: 0 })}
          disabled={transform.k === 1 && transform.x === 0 && transform.y === 0}
        >
          <WorldIcon />
        </MapButton>
        {recallFrame && (
          <MapButton
            label="Вернуть масштаб ареала"
            onClick={restoreFrame}
            disabled={!frameTarget || sameView(transform, frameTarget)}
          >
            <ResetIcon />
          </MapButton>
        )}
      </div>
    </div>
  )
}

function MapButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <span className="map-control">
      <button type="button" aria-label={label} disabled={disabled} onClick={onClick}>
        {children}
      </button>
      <span className="map-tip" aria-hidden="true">
        {label}
      </span>
    </span>
  )
}

function WorldIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="5.7" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <ellipse cx="8" cy="8" rx="2.35" ry="5.7" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M2.3 8h11.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

function ResetIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3.2 8a4.8 4.8 0 1 0 1.2-3.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path d="M3 2.8v3.1h3.1" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

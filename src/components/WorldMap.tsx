import { geoEqualEarth, geoGraticule, geoPath } from 'd3-geo'
import type { GeoPath, GeoProjection } from 'd3-geo'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { inContinent } from '../data/continents'
import { PLACES } from '../data/places'
import { countryNameById, landPieces } from '../data/world'
import type { RangeView } from '../birds/types'
import { kindRank, type PoliticalRegion, type Region, type RegionKind } from '../kinds'

interface Transform {
  k: number
  x: number
  y: number
}

interface TipLabel {
  id: string
  name: string
  kind: RegionKind
}

interface Paint {
  kind: RegionKind
  labels: TipLabel[]
}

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

const MIN_K = 1
const MAX_K = 10

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

interface Bounds {
  x0: number
  y0: number
  x1: number
  y1: number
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

function selectionBounds(path: GeoPath, selected: Region[]): Bounds | null {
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

function fitToRegions(projection: GeoProjection, selected: Region[], width: number, height: number): Transform {
  const box = selectionBounds(geoPath(projection), selected)
  if (!box || width < 2 || height < 2) return { k: 1, x: 0, y: 0 }
  const boxWidth = Math.max(box.x1 - box.x0, 1)
  const boxHeight = Math.max(box.y1 - box.y0, 1)
  const inset = { left: 20, right: 72, top: 52, bottom: 68 }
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

function frameKeyFor(selectionKey: string, view: RangeView | null) {
  if (!view) return `${selectionKey}#auto`
  return `${selectionKey}#${view.k}:${view.lon}:${view.lat}`
}

function regionFullyVisible(box: Bounds, view: Transform, width: number, height: number) {
  const left = box.x0 * view.k + view.x
  const top = box.y0 * view.k + view.y
  const right = box.x1 * view.k + view.x
  const bottom = box.y1 * view.k + view.y
  return left >= -1 && top >= -1 && right <= width + 1 && bottom <= height + 1
}

function viewToTransform(projection: GeoProjection, view: RangeView, width: number, height: number): Transform {
  const projected = projection([view.lon, view.lat])
  if (!projected || !Number.isFinite(projected[0]) || !Number.isFinite(projected[1])) return { k: 1, x: 0, y: 0 }
  const k = clamp(view.k, MIN_K, MAX_K)
  return {
    k,
    x: width / 2 - projected[0] * k,
    y: height / 2 - projected[1] * k,
  }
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
  onEnter,
  onMove,
  onLeave,
}: {
  lands: PreparedLand[]
  paint: Map<string, Paint>
  hotKey: string | null
  onEnter: (pieceKey: string, countryId: string, event: ReactPointerEvent<SVGPathElement>) => void
  onMove: (pieceKey: string, countryId: string, event: ReactPointerEvent<SVGPathElement>) => void
  onLeave: (countryId: string) => void
}) {
  return lands.map((piece) => {
    const painted = paint.get(piece.key)
    const hot = Boolean(painted && piece.countryId && hotKey === piece.countryId)
    return (
      <path
        key={piece.key}
        d={piece.d}
        className={painted ? `zone zone-${painted.kind}${hot ? ' is-hot' : ''}` : 'land'}
        pointerEvents={painted ? 'auto' : 'none'}
        aria-label={painted ? painted.labels.map((label) => label.name).join(', ') : undefined}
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
      />
    )
  })
})

const PlaceLayer = memo(function PlaceLayer({
  places,
  hotKey,
  onEnter,
  onMove,
  onLeave,
}: {
  places: PreparedPlace[]
  hotKey: string | null
  onEnter: (placeId: string, name: string, event: ReactPointerEvent<SVGPathElement>) => void
  onMove: (placeId: string, event: ReactPointerEvent<SVGPathElement>) => void
  onLeave: (placeId: string) => void
}) {
  return places.map((place) => (
    <path
      key={place.id}
      d={place.d}
      className={hotKey === place.id ? 'place-zone is-hot' : 'place-zone'}
      aria-label={place.name}
      onPointerEnter={(event) => onEnter(place.id, place.name, event)}
      onPointerMove={(event) => onMove(place.id, event)}
      onPointerLeave={() => onLeave(place.id)}
    />
  ))
})

export function WorldMap({
  selected,
  focusSelection = false,
  savedView = null,
  onSaveView,
}: {
  selected: Region[]
  focusSelection?: boolean
  savedView?: RangeView | null
  onSaveView?: (view: RangeView) => void
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const hotKeyRef = useRef<string | null>(null)
  const shownPieceRef = useRef<string | null>(null)
  const dragRef = useRef<{ moved: boolean } | null>(null)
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
    const countries = selected.filter(
      (region): region is PoliticalRegion => region.kind === 'country',
    )
    const continents = selected.filter(
      (region): region is PoliticalRegion => region.kind === 'continent',
    )
    const next = new Map<string, Paint>()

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
  }, [selected])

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

  const placeTip = useCallback((x: number, y: number) => {
    const frame = frameRef.current
    const el = tipRef.current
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

  useLayoutEffect(() => {
    if (!tip) return
    placeTip(tipPos.current.x, tipPos.current.y)
  }, [placeTip, tip])

  const clearTip = useCallback(() => {
    hotKeyRef.current = null
    shownPieceRef.current = null
    setHotKey(null)
    setTip(null)
  }, [])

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
      } else {
        placeTip(point.x, point.y)
      }
    },
    [localPoint, paint, placeTip],
  )

  const showPlace = useCallback(
    (placeId: string, name: string, event: ReactPointerEvent<SVGPathElement>) => {
      if (dragRef.current?.moved) return
      const point = localPoint(event)
      tipPos.current = point
      hotKeyRef.current = placeId
      setHotKey(placeId)
      setTip({ labels: [{ id: placeId, name, kind: 'place' }] })
    },
    [localPoint],
  )

  const movePlace = useCallback(
    (placeId: string, event: ReactPointerEvent<SVGPathElement>) => {
      if (dragRef.current?.moved || hotKeyRef.current !== placeId) return
      const point = localPoint(event)
      tipPos.current = point
      placeTip(point.x, point.y)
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
              onEnter={showCountry}
              onMove={showCountry}
              onLeave={hideCountry}
            />
            <PlaceLayer
              places={activePlaces}
              hotKey={hotKey}
              onEnter={showPlace}
              onMove={movePlace}
              onLeave={hidePlace}
            />
          </g>
        </svg>
      )}
      <div ref={tipRef} className={tip ? 'tip is-on' : 'tip'} role="tooltip">
        {tip?.labels.map((label) => (
          <div className="tip-line" key={label.id}>
            <i className={`swatch swatch-${label.kind}`} />
            <span>{label.name}</span>
          </div>
        ))}
        {tip?.hint && <div className="tip-hint">{tip.hint}</div>}
      </div>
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
      <div className="map-controls">
        <button type="button" aria-label="Приблизить" onClick={() => zoomBy(1.4)} disabled={transform.k >= MAX_K - 0.01}>
          +
        </button>
        <button type="button" aria-label="Отдалить" onClick={() => zoomBy(1 / 1.4)} disabled={transform.k <= MIN_K + 0.001}>
          −
        </button>
        <button
          type="button"
          aria-label="Вернуть обзор мира"
          onClick={() => setTransform({ k: 1, x: 0, y: 0 })}
          disabled={transform.k === 1 && transform.x === 0 && transform.y === 0}
        >
          <ResetIcon />
        </button>
      </div>
    </div>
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

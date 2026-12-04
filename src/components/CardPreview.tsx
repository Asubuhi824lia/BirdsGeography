import { useEffect, useRef, useState } from 'react'
import type { RangeView } from '../birds/types'
import { RangeThumb } from './RangeThumb'

const WHEEL_STEP = 56

export function CardPreview({
  images,
  regionIds,
  view,
}: {
  images: Blob[]
  regionIds: string[]
  view: RangeView | null
}) {
  const frameRef = useRef<HTMLSpanElement>(null)
  const carry = useRef(0)
  const [urls, setUrls] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [smooth, setSmooth] = useState(false)

  useEffect(() => {
    const next = images.map((blob) => URL.createObjectURL(blob))
    setUrls(next)
    setIndex(0)
    setSmooth(false)
    return () => {
      for (const url of next) URL.revokeObjectURL(url)
    }
  }, [images])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame || urls.length < 2) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      carry.current += delta
      const jumps = Math.trunc(carry.current / WHEEL_STEP)
      if (jumps === 0) return
      carry.current -= jumps * WHEEL_STEP
      setSmooth(false)
      setIndex((current) => Math.min(urls.length - 1, Math.max(0, current + jumps)))
    }
    frame.addEventListener('wheel', onWheel, { passive: false })
    return () => frame.removeEventListener('wheel', onWheel)
  }, [urls.length])

  function onLeave() {
    carry.current = 0
    if (index === 0) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setSmooth(!reduce)
    setIndex(0)
  }

  const slides = Math.max(urls.length, 1)

  return (
    <span
      ref={frameRef}
      className="bird-card-media"
      onMouseLeave={onLeave}
    >
      <span
        className={smooth ? 'bird-card-track is-smooth' : 'bird-card-track'}
        style={{ transform: `translateX(${-index * 100}%)` }}
        onTransitionEnd={() => setSmooth(false)}
      >
        {Array.from({ length: slides }, (_, slide) => {
          const url = urls[slide]
          if (slide === 0) {
            return (
              <span className="bird-card-slide is-split" key="first">
                <span className="bird-card-pane">
                  {url ? <img src={url} alt="" /> : <span className="cover-empty">Нет фото</span>}
                </span>
                <span className="bird-card-pane">
                  <RangeThumb regionIds={regionIds} view={view} />
                </span>
              </span>
            )
          }
          return (
            <span className="bird-card-slide" key={url}>
              <img src={url} alt="" />
            </span>
          )
        })}
      </span>
      {urls.length > 1 && (
        <span className="bird-card-dots" aria-hidden="true">
          {urls.map((url, dot) => (
            <i key={url} className={dot === index ? 'is-on' : undefined} />
          ))}
        </span>
      )}
    </span>
  )
}

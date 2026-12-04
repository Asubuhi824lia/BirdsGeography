import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { Link, useParams } from 'react-router'
import confetti from 'canvas-confetti'
import { regionsByIds } from '../data/catalog'
import { loadBirdList } from '../birds/storage'
import { loadSets, membersOf, saveMatchNames } from '../birds/sets'
import type { BirdSet } from '../birds/sets'
import { birdTitle } from '../birds/types'
import type { AlternativeName, BirdSummary } from '../birds/types'
import { BirdNames } from '../components/BirdNames'
import { BirdPhoto } from '../components/BirdPhoto'
import { NameNote } from '../components/NameNote'
import { PageFrame } from '../components/PageFrame'
import { WorldMap } from '../components/WorldMap'
import type { MapSpecies } from '../components/WorldMap'

const NO_SPECIES: string[] = []
const BURST_COLORS = ['#c24e1d', '#0f6e64', '#5d3f96', '#1d6ca8', '#2fbf78', '#b8860b']

interface Drag {
  id: string
  x: number
  y: number
  dx: number
  dy: number
  width: number
  height: number
  originX: number
  originY: number
}

function shuffle(ids: string[]) {
  const next = [...ids]
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1))
    const current = next[index]
    const other = next[swap]
    if (current === undefined || other === undefined) continue
    next[index] = other
    next[swap] = current
  }
  return next
}

function mistakeLabel(count: number) {
  if (count === 0) return 'Без ошибок'
  const mod10 = count % 10
  const mod100 = count % 100
  const word =
    mod10 === 1 && mod100 !== 11
      ? 'ошибка'
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
        ? 'ошибки'
        : 'ошибок'
  return `${count} ${word}`
}

function launchConfetti() {
  const shapes: Array<'circle' | 'square'> = ['circle', 'square']
  const burst = {
    colors: BURST_COLORS,
    disableForReducedMotion: true,
    ticks: 200,
    gravity: 0.95,
    scalar: 0.85,
    shapes,
    zIndex: 80,
  }
  void confetti({ ...burst, particleCount: 70, spread: 68, origin: { x: 0.5, y: 0.32 } })
  void confetti({ ...burst, particleCount: 36, spread: 90, startVelocity: 28, origin: { x: 0.18, y: 0.42 } })
  void confetti({ ...burst, particleCount: 36, spread: 90, startVelocity: 28, origin: { x: 0.82, y: 0.42 } })
}

function slotAt(x: number, y: number) {
  const node = document.elementFromPoint(x, y)
  return node?.closest<HTMLElement>('[data-slot]')?.dataset.slot ?? null
}

function matchAlias(bird: BirdSummary, names: Record<string, string>) {
  const chosen = names[bird.id]
  if (!chosen) return undefined
  return bird.alternativeNames.find((item) => item.name === chosen)
}

function MatchNames({ bird, alias }: { bird: BirdSummary; alias?: AlternativeName }) {
  if (!alias) return <BirdNames bird={bird} />
  return (
    <>
      <span className="species-title-line">
        <NameNote className="bird-card-title" name={alias.name} etymology={alias.etymology} />
      </span>
      <NameNote className="latin" name={bird.latinName} etymology={bird.latinEtymology} />
    </>
  )
}

function MatchCard({ bird, alias }: { bird: BirdSummary; alias?: AlternativeName }) {
  return (
    <div className="match-card">
      <BirdPhoto blob={bird.images[0]} />
      <span className="species-copy">
        <MatchNames bird={bird} alias={alias} />
      </span>
    </div>
  )
}

export default function SetMatchPage() {
  const { id } = useParams()
  const [birds, setBirds] = useState<BirdSummary[]>([])
  const [set, setSet] = useState<BirdSet | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [deck, setDeck] = useState<string[]>([])
  const [placed, setPlaced] = useState<Set<string>>(() => new Set())
  const [hovered, setHovered] = useState<string[]>([])
  const [lift, setLift] = useState<{ id: string; width: number; height: number } | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const [wrong, setWrong] = useState<{ id: string; tick: number } | null>(null)
  const [mistakes, setMistakes] = useState(0)
  const [finished, setFinished] = useState(false)
  const [modal, setModal] = useState(false)
  const [settings, setSettings] = useState(false)
  const [matchNames, setMatchNames] = useState<Record<string, string>>({})
  const dragRef = useRef<Drag | null>(null)
  const flyingRef = useRef(false)
  const ghostRef = useRef<HTMLDivElement>(null)
  const placedRef = useRef(placed)

  useEffect(() => {
    let cancelled = false
    setReady(false)
    void Promise.all([Promise.resolve(loadSets()), loadBirdList()])
      .then(([sets, list]) => {
        if (cancelled) return
        const found = sets.find((item) => item.id === id) ?? null
        const next = found ? membersOf(found, list.cards) : []
        placedRef.current = new Set()
        setBirds(list.cards)
        setSet(found)
        setDeck(shuffle(next.map((member) => member.bird.id)))
        setPlaced(new Set())
        setMistakes(0)
        setFinished(false)
        setModal(false)
        setSettings(false)
        setMatchNames(found?.matchNames ?? {})
        setHovered([])
        setReady(true)
      })
      .catch(() => {
        if (!cancelled) {
          setError('Не удалось открыть подборку.')
          setReady(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [id])

  const members = useMemo(() => (set ? membersOf(set, birds) : []), [birds, set])
  const byId = useMemo(() => new Map(members.map((member) => [member.bird.id, member])), [members])

  useEffect(() => {
    document.title = set ? `${set.theme} — сопоставление` : 'Сопоставление'
    return () => {
      document.title = 'География мира'
    }
  }, [set])

  useEffect(() => {
    if (!modal && !settings) return
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (settings) setSettings(false)
      else setModal(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modal, settings])

  const species = useMemo<MapSpecies[]>(
    () =>
      members.map((member) => ({
        id: member.bird.id,
        name: member.bird.russianName.trim() || member.bird.latinName.trim(),
        color: member.color,
        regions: regionsByIds(member.bird.rangeRegionIds),
      })),
    [members],
  )
  const selected = useMemo(
    () => regionsByIds([...new Set(members.flatMap((member) => member.bird.rangeRegionIds))]),
    [members],
  )

  const onHover = useCallback((ids: string[]) => {
    setHovered((current) => (current.length === ids.length && current.every((item, index) => item === ids[index]) ? current : ids))
  }, [])

  useLayoutEffect(() => {
    const drag = dragRef.current
    const ghost = ghostRef.current
    if (!drag || !ghost) return
    ghost.style.transform = `translate(${drag.x}px, ${drag.y}px)`
  }, [lift])

  function clearDrag() {
    flyingRef.current = false
    dragRef.current = null
    setLift(null)
    setOverId(null)
  }

  function flyTo(x: number, y: number, then: () => void) {
    const ghost = ghostRef.current
    flyingRef.current = true
    if (!ghost || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      then()
      return
    }
    ghost.style.transition = 'transform 280ms ease'
    ghost.style.transform = `translate(${x}px, ${y}px)`
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      ghost.removeEventListener('transitionend', finish)
      ghost.style.transition = ''
      then()
    }
    ghost.addEventListener('transitionend', finish)
    window.setTimeout(finish, 360)
  }

  function finishCorrect(birdId: string) {
    const next = new Set(placedRef.current)
    next.add(birdId)
    placedRef.current = next
    setPlaced(next)
    setDeck((current) => current.filter((item) => item !== birdId))
    clearDrag()
    if (members.length > 0 && next.size === members.length) {
      setFinished(true)
      setModal(true)
      launchConfetti()
    }
  }

  function flyHome(birdId: string) {
    const node = document.querySelector<HTMLElement>(`[data-card="${CSS.escape(birdId)}"]`)
    const home = node?.getBoundingClientRect()
    if (!home) {
      clearDrag()
      return
    }
    flyTo(home.left, home.top, clearDrag)
  }

  function markWrong(slotId: string) {
    const tick = Date.now()
    setWrong({ id: slotId, tick })
    window.setTimeout(() => {
      setWrong((current) => (current?.tick === tick ? null : current))
    }, 520)
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>, birdId: string) {
    if (event.button !== 0 || dragRef.current || flyingRef.current) return
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // A synthetic pointer has nothing to capture.
    }
    dragRef.current = {
      id: birdId,
      x: rect.left,
      y: rect.top,
      dx: event.clientX - rect.left,
      dy: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      originX: event.clientX,
      originY: event.clientY,
    }
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || flyingRef.current) return
    drag.x = event.clientX - drag.dx
    drag.y = event.clientY - drag.dy
    const moved = Math.hypot(event.clientX - drag.originX, event.clientY - drag.originY) > 4
    if (moved) setLift((current) => current ?? { id: drag.id, width: drag.width, height: drag.height })
    const ghost = ghostRef.current
    if (ghost) ghost.style.transform = `translate(${drag.x}px, ${drag.y}px)`
    const slot = slotAt(event.clientX, event.clientY)
    setOverId((current) => (current === slot ? current : slot))
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current
    if (!drag || flyingRef.current) return
    const moved = Math.hypot(event.clientX - drag.originX, event.clientY - drag.originY) > 4
    const slot = moved ? slotAt(event.clientX, event.clientY) : null
    setOverId(null)
    if (!slot) {
      if (!moved) clearDrag()
      else flyHome(drag.id)
      return
    }
    if (slot === drag.id) {
      const node = document.querySelector<HTMLElement>(`[data-slot="${CSS.escape(slot)}"]`)
      const rect = node?.getBoundingClientRect()
      flyTo(rect ? rect.left + 8 : drag.x, rect ? rect.top + 8 : drag.y, () => finishCorrect(drag.id))
      return
    }
    setMistakes((count) => count + 1)
    markWrong(slot)
    flyHome(drag.id)
  }

  function chooseName(birdId: string, name: string) {
    const next = { ...matchNames }
    if (name) next[birdId] = name
    else delete next[birdId]
    setMatchNames(next)
    if (set) saveMatchNames(set.id, next)
  }

  function restart() {
    placedRef.current = new Set()
    setPlaced(new Set())
    setDeck(shuffle(members.map((member) => member.bird.id)))
    setMistakes(0)
    setFinished(false)
    setModal(false)
    setWrong(null)
    setHovered([])
    clearDrag()
  }

  const dragBird = lift ? byId.get(lift.id)?.bird : undefined

  if (!ready) {
    return (
      <PageFrame title="Сопоставление">
        <p className="empty-note">Открываю подборку…</p>
      </PageFrame>
    )
  }

  if (error || !set) {
    return (
      <PageFrame title="Сопоставление">
        <p className="back-line">
          <Link className="text-link" to="/">
            Все подборки
          </Link>
        </p>
        <p className="empty-note">{error || 'Такой подборки нет.'}</p>
      </PageFrame>
    )
  }

  const exitTo = `/sets/${set.id}`

  return (
    <main className="app match-app">
      <header className="match-top">
        {finished && !modal && (
          <div className="match-banner">
            <p className="match-result-line">Сопоставлено. {mistakeLabel(mistakes)}</p>
            <span className="match-actions">
              <button type="button" className="ghost-btn" onClick={restart}>
                Повторить
              </button>
              <Link className="text-link" to={exitTo}>
                Выйти
              </Link>
            </span>
          </div>
        )}
        <p className="match-guide">
          {members.length === 0
            ? 'В подборке нет птиц для сопоставления.'
            : 'Перенесите птицу на рамку её ареала. Наведите на рамку или на карту — видно место и цвет, без названия вида.'}
        </p>
      </header>
      <aside className="panel match-deck">
        <header className="panel-head">
          <p className="eyebrow">Птицы</p>
        </header>
        {members.length === 0 ? (
          <p className="empty-note">В подборке нет птиц.</p>
        ) : deck.length === 0 ? (
          <p className="empty-note">Все птицы на своих ареалах.</p>
        ) : (
          <ul className="set-species">
            {deck.map((birdId) => {
              const member = byId.get(birdId)
              if (!member) return null
              const alias = matchAlias(member.bird, matchNames)
              return (
                <li key={birdId}>
                  <div
                    data-card={birdId}
                    className={lift?.id === birdId ? 'match-card is-lifted' : 'match-card'}
                    onPointerDown={(event) => onPointerDown(event, birdId)}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={() => {
                      if (!dragRef.current || flyingRef.current) return
                      flyHome(birdId)
                    }}
                  >
                    <BirdPhoto blob={member.bird.images[0]} />
                    <span className="species-copy">
                      <MatchNames bird={member.bird} alias={alias} />
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </aside>
      <WorldMap
        selected={selected}
        focusSelection
        recallFrame
        species={species}
        activeSpeciesIds={hovered.length > 0 ? hovered : NO_SPECIES}
        onSpeciesPoint={onHover}
        labelMode="place"
      />
      <aside className="panel match-slots">
        <header className="panel-head">
          <div className="panel-nav">
            <Link className="text-link eyebrow" to="/">
              Подборки
            </Link>
            <span className="panel-links">
              {members.length > 0 && (
                <button type="button" className="text-link" onClick={() => setSettings(true)}>
                  Настройки
                </button>
              )}
              <Link className="text-link" to={exitTo}>
                К подборке
              </Link>
            </span>
          </div>
          <h1>{set.theme}</h1>
        </header>
        <ul className="set-species">
          {members.map((member) => {
            const filled = placed.has(member.bird.id)
            const hot = hovered.includes(member.bird.id) || overId === member.bird.id
            const missed = wrong?.id === member.bird.id
            return (
              <li
                key={member.bird.id}
                data-slot={member.bird.id}
                className={`match-slot${hot ? ' is-hot' : ''}${missed ? ' is-wrong' : ''}${filled ? ' is-filled' : ''}`}
                style={{ '--slot': member.color } as CSSProperties}
                onMouseEnter={() => onHover([member.bird.id])}
                onMouseLeave={() => onHover([])}
              >
                {missed && <span key={wrong.tick} className="match-miss" aria-hidden="true" />}
                {filled && <MatchCard bird={member.bird} alias={matchAlias(member.bird, matchNames)} />}
              </li>
            )
          })}
        </ul>
      </aside>
      {dragBird && lift && (
        <div ref={ghostRef} className="match-ghost" style={{ width: lift.width, height: lift.height }}>
          <MatchCard bird={dragBird} alias={matchAlias(dragBird, matchNames)} />
        </div>
      )}
      {settings && (
        <div className="match-modal" role="presentation" onClick={() => setSettings(false)}>
          <div
            className="match-dialog is-settings"
            role="dialog"
            aria-modal="true"
            aria-labelledby="match-settings-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button type="button" className="match-close" aria-label="Закрыть" onClick={() => setSettings(false)}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
            <h2 id="match-settings-title">Настройки сопоставления</h2>
            <p className="match-settings-note">
              Выберите название из других имён птицы. Оно заменит основное, латинское название останется.
            </p>
            <ul className="match-settings">
              {members.map((member) => {
                const stored = matchNames[member.bird.id] ?? ''
                const value = member.bird.alternativeNames.some((item) => item.name === stored) ? stored : ''
                return (
                  <li key={member.bird.id}>
                    {member.bird.alternativeNames.length > 0 ? (
                      <label className="match-name-field">
                        <span>{birdTitle(member.bird)}</span>
                        <select value={value} onChange={(event) => chooseName(member.bird.id, event.target.value)}>
                          <option value="">Основное название</option>
                          {member.bird.alternativeNames.map((item, index) => (
                            <option key={`${index}-${item.name}`} value={item.name}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <p className="match-name-note">
                        <span>{birdTitle(member.bird)}</span>
                        Других названий нет.
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}
      {modal && (
        <div className="match-modal" role="presentation" onClick={() => setModal(false)}>
          <div
            className="match-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="match-done-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button type="button" className="match-close" aria-label="Закрыть" onClick={() => setModal(false)}>
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
            <h2 id="match-done-title">Сопоставлено</h2>
            <p className="match-errors">{mistakeLabel(mistakes)}</p>
            <div className="match-actions">
              <button type="button" className="primary-btn" onClick={restart}>
                Повторить
              </button>
              <Link className="ghost-btn" to={exitTo}>
                Выйти
              </Link>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

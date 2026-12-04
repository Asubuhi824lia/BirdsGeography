import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { regionsByIds } from '../data/catalog'
import { loadBirdList } from '../birds/storage'
import { deleteSet, loadSets, membersOf, speciesCountLabel } from '../birds/sets'
import type { BirdSet, SetMember } from '../birds/sets'
import type { BirdSummary } from '../birds/types'
import { BirdNames } from '../components/BirdNames'
import { BirdPhoto } from '../components/BirdPhoto'
import { PageFrame } from '../components/PageFrame'
import { WorldMap } from '../components/WorldMap'
import type { MapSpecies } from '../components/WorldMap'

const NO_SPECIES: string[] = []

function sameIds(a: string[], b: string[]) {
  return a.length === b.length && a.every((id, index) => id === b[index])
}

function RangeNote({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const trimmed = text.trim()
  if (!trimmed) return null
  const long = trimmed.length > 110 || trimmed.includes('\n')
  return (
    <div className="set-range-block">
      {open ? (
        <div className="set-range is-open">
          {trimmed.split(/\r?\n/).map((part, index) => (
            <p key={index}>{part || '\u00a0'}</p>
          ))}
        </div>
      ) : (
        <p className="set-range">{trimmed}</p>
      )}
      {long && (
        <button
          type="button"
          className="set-range-toggle"
          onClick={(event) => {
            event.stopPropagation()
            setOpen((value) => !value)
          }}
        >
          {open ? 'Свернуть' : 'Развернуть'}
        </button>
      )}
    </div>
  )
}

function SpeciesRow({
  member,
  hot,
  pinned,
  onHover,
  onToggle,
}: {
  member: SetMember
  hot: boolean
  pinned: boolean
  onHover: (ids: string[]) => void
  onToggle: (id: string) => void
}) {
  const { bird, color } = member
  return (
    <li
      id={`species-${bird.id}`}
      className={`species-row${hot ? ' is-hot' : ''}${pinned ? ' is-pinned' : ''}`}
      style={{ '--pin': color } as CSSProperties}
      onMouseEnter={() => onHover([bird.id])}
      onMouseLeave={() => onHover([])}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('button')) return
        onToggle(bird.id)
      }}
    >
      <BirdPhoto blob={bird.images[0]} />
      <span className="species-copy">
        <BirdNames bird={bird} mark={color} />
        <RangeNote text={bird.rangeDescription} />
      </span>
    </li>
  )
}

export default function SetViewPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [birds, setBirds] = useState<BirdSummary[]>([])
  const [set, setSet] = useState<BirdSet | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [hovered, setHovered] = useState<string[]>([])
  const [pinned, setPinned] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setReady(false)
    setPinned(null)
    setHovered([])
    void Promise.all([Promise.resolve(loadSets()), loadBirdList()])
      .then(([sets, list]) => {
        if (cancelled) return
        setBirds(list.cards)
        setSet(sets.find((item) => item.id === id) ?? null)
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

  useEffect(() => {
    document.title = set?.theme || 'Подборка'
    return () => {
      document.title = 'География мира'
    }
  }, [set])

  const members = useMemo(() => (set ? membersOf(set, birds) : []), [birds, set])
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
  const active = useMemo(() => {
    const ids: string[] = []
    if (pinned) ids.push(pinned)
    for (const id of hovered) {
      if (!ids.includes(id)) ids.push(id)
    }
    return ids.length > 0 ? ids : NO_SPECIES
  }, [hovered, pinned])

  const onHover = useCallback((ids: string[]) => {
    setHovered((current) => (sameIds(current, ids) ? current : ids))
  }, [])

  const togglePin = useCallback((speciesId: string) => {
    setPinned((current) => (current === speciesId ? null : speciesId))
  }, [])

  function remove() {
    if (!set || !window.confirm(`Удалить подборку «${set.theme}»?`)) return
    deleteSet(set.id)
    navigate('/')
  }

  if (!ready) {
    return (
      <PageFrame title="Подборка">
        <p className="empty-note">Открываю подборку…</p>
      </PageFrame>
    )
  }

  if (error || !set) {
    return (
      <PageFrame title="Подборка">
        <p className="back-line">
          <Link className="text-link" to="/">
            Все подборки
          </Link>
        </p>
        <p className="empty-note">{error || 'Такой подборки нет.'}</p>
      </PageFrame>
    )
  }

  return (
    <main className="app">
      <aside className="panel set-panel">
        <header className="panel-head">
          <div className="panel-nav">
            <Link className="text-link" to="/">
              Подборки
            </Link>
            <span className="panel-links">
              <Link className="text-link" to={`/sets/${set.id}/edit`}>
                Изменить
              </Link>
              <button type="button" className="text-link" onClick={remove}>
                Удалить
              </button>
            </span>
          </div>
          <h1>{set.theme}</h1>
          <p className="lede">
            {members.length === 0
              ? 'Карточек из этой подборки больше нет.'
              : `${speciesCountLabel(members.length)}. Наведите, чтобы выделить ареал и поставить подпись. Щелчок закрепляет их.`}
          </p>
        </header>
        <ul className="set-species">
          {members.map((member) => (
            <SpeciesRow
              key={member.bird.id}
              member={member}
              hot={hovered.length > 0 ? hovered.includes(member.bird.id) : pinned === member.bird.id}
              pinned={pinned === member.bird.id}
              onHover={onHover}
              onToggle={togglePin}
            />
          ))}
        </ul>
      </aside>
      <WorldMap
        selected={selected}
        focusSelection
        recallFrame
        species={species}
        activeSpeciesIds={active}
        onSpeciesPoint={onHover}
        onSpeciesPick={togglePin}
      />
    </main>
  )
}

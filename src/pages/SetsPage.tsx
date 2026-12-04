import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { loadBirdList } from '../birds/storage'
import { loadSets, membersOf, speciesCountLabel } from '../birds/sets'
import type { BirdSet } from '../birds/sets'
import type { BirdSummary } from '../birds/types'
import { PageFrame } from '../components/PageFrame'
import { RangeThumb } from '../components/RangeThumb'

function createdOn(timestamp: number) {
  return new Date(timestamp).toLocaleDateString('ru', { day: 'numeric', month: 'short', year: 'numeric' })
}

function SetCard({ set, birds }: { set: BirdSet; birds: BirdSummary[] }) {
  const members = useMemo(() => membersOf(set, birds), [set, birds])
  const layers = useMemo(
    () => members.map((member) => ({ regionIds: member.bird.rangeRegionIds, color: member.color })),
    [members],
  )
  const openSet = `/sets/${set.id}`
  return (
    <li>
      <article className="set-card">
        <span className="set-card-map">
          <Link className="set-card-map-link" to={openSet} aria-label={set.theme}>
            <RangeThumb regionIds={[]} view={null} layers={layers} crop="meet" />
          </Link>
          {members.length > 0 && (
            <span className="set-card-shade">
              <Link className="set-card-match" to={`/sets/${set.id}/match`}>
                Сопоставить
              </Link>
            </span>
          )}
        </span>
        <Link className="set-card-body" to={openSet}>
          <span className="set-card-theme">{set.theme}</span>
          <span className="set-card-meta">
            Создана {createdOn(set.createdAt)} · {speciesCountLabel(members.length)}
          </span>
        </Link>
        {members.length > 0 && (
          <Link className="text-link set-card-match-foot" to={`/sets/${set.id}/match`}>
            Сопоставить
          </Link>
        )}
      </article>
    </li>
  )
}

export default function SetsPage() {
  const [sets, setSets] = useState<BirdSet[]>([])
  const [birds, setBirds] = useState<BirdSummary[]>([])
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    void Promise.all([Promise.resolve(loadSets()), loadBirdList()])
      .then(([nextSets, list]) => {
        if (cancelled) return
        setSets(nextSets)
        setBirds(list.cards)
        setReady(true)
      })
      .catch(() => {
        if (!cancelled) {
          setError('Не удалось открыть подборки.')
          setReady(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <PageFrame title="Подборки">
      <div className="sheet-head">
        <div>
          <h1>Подборки</h1>
          <p className="lede">
            Подборка собирает несколько видов вокруг одной темы и показывает их ареалы на общей карте.
          </p>
        </div>
        <div className="sheet-actions">
          <Link className="primary-btn" to="/sets/new">
            Новая подборка
          </Link>
        </div>
      </div>
      {error && <p className="field-error">{error}</p>}
      {ready && !error && sets.length === 0 && (
        <p className="empty-note">Пока нет ни одной подборки. Выберите виды из карточек и задайте тему.</p>
      )}
      {sets.length > 0 && (
        <ul className="card-grid set-grid">
          {sets.map((set) => (
            <SetCard key={set.id} set={set} birds={birds} />
          ))}
        </ul>
      )}
    </PageFrame>
  )
}

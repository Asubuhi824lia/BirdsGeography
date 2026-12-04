import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { loadBirdList } from '../birds/storage'
import { deleteSet, loadSets, saveSet, speciesColor, speciesCountLabel } from '../birds/sets'
import type { BirdSummary } from '../birds/types'
import { BirdNames } from '../components/BirdNames'
import { BirdPhoto } from '../components/BirdPhoto'
import { PageFrame } from '../components/PageFrame'

function foldRank(value: string) {
  return value.trim().replace(/\s+/g, ' ').replaceAll('\u0301', '').toLocaleLowerCase('ru')
}

interface OrderTab {
  key: string
  title: string
  latin: boolean
  birds: BirdSummary[]
}

function orderTabs(birds: BirdSummary[]): OrderTab[] {
  const unsorted: BirdSummary[] = []
  const orders = new Map<string, OrderTab>()
  for (const bird of birds) {
    const key = foldRank(bird.orderLatin) || foldRank(bird.orderRussian)
    if (!key) {
      unsorted.push(bird)
      continue
    }
    const existing = orders.get(key)
    if (existing) {
      existing.birds.push(bird)
      if (existing.latin && bird.orderRussian.trim()) {
        existing.title = bird.orderRussian.trim()
        existing.latin = false
      }
      continue
    }
    const russian = bird.orderRussian.trim()
    orders.set(key, {
      key,
      title: russian || bird.orderLatin.trim(),
      latin: !russian,
      birds: [bird],
    })
  }
  const named = [...orders.values()].sort((a, b) =>
    a.title.replaceAll('\u0301', '').localeCompare(b.title.replaceAll('\u0301', ''), 'ru', { sensitivity: 'base' }),
  )
  return unsorted.length > 0 ? [{ key: 'unsorted', title: 'Без отряда', latin: false, birds: unsorted }, ...named] : named
}

export default function SetEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [localId] = useState(() => crypto.randomUUID())
  const [birds, setBirds] = useState<BirdSummary[]>([])
  const [theme, setTheme] = useState('')
  const [birdIds, setBirdIds] = useState<string[]>([])
  const [ready, setReady] = useState(false)
  const [missing, setMissing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [chosenTab, setChosenTab] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setReady(false)
    void Promise.all([loadBirdList(), Promise.resolve(loadSets())])
      .then(([list, sets]) => {
        if (cancelled) return
        setBirds(list.cards)
        if (!id) {
          setTheme('')
          setBirdIds([])
          setMissing(false)
        } else {
          const found = sets.find((set) => set.id === id)
          if (!found) {
            setMissing(true)
          } else {
            setMissing(false)
            setTheme(found.theme)
            setBirdIds(found.birdIds.filter((birdId) => list.cards.some((bird) => bird.id === birdId)))
          }
        }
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

  function toggleBird(birdId: string) {
    setBirdIds((current) =>
      current.includes(birdId) ? current.filter((item) => item !== birdId) : [...current, birdId],
    )
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const themeText = theme.trim()
    if (!themeText) {
      setError('Укажите тему подборки.')
      return
    }
    if (birdIds.length === 0) {
      setError('Выберите хотя бы один вид.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const setId = id ?? localId
      saveSet({ id: setId, theme: themeText, birdIds })
      navigate(`/sets/${setId}`)
    } catch {
      setError('Не удалось сохранить подборку.')
      setSaving(false)
    }
  }

  function removeSet() {
    if (!id) return
    const name = theme.trim()
    if (!window.confirm(name ? `Удалить подборку «${name}»?` : 'Удалить эту подборку?')) return
    deleteSet(id)
    navigate('/')
  }

  const tabs = useMemo(() => orderTabs(birds), [birds])
  const activeTab = tabs.find((tab) => tab.key === chosenTab) ?? tabs[0]
  const title = id ? 'Изменение подборки' : 'Новая подборка'

  if (missing) {
    return (
      <PageFrame title="Подборка">
        <p className="back-line">
          <Link className="text-link" to="/">
            Все подборки
          </Link>
        </p>
        <p className="empty-note">Такой подборки нет.</p>
      </PageFrame>
    )
  }

  return (
    <PageFrame title={title}>
      <p className="back-line">
        <Link className="text-link" to={id ? `/sets/${id}` : '/'}>
          {id ? 'К подборке' : 'Все подборки'}
        </Link>
      </p>
      <div className="sheet-head">
        <div>
          <h1>{title}</h1>
          <p className="lede">Тема — признак, по которому виды собраны вместе. После сохранения откроется общая карта ареалов.</p>
        </div>
      </div>
      {!ready && !error && <p className="empty-note">Открываю карточки…</p>}
      {ready && birds.length === 0 && (
        <>
          <p className="empty-note">
            Сначала добавьте карточки птиц.{' '}
            <Link className="text-link" to="/birds/new">
              Новая карточка
            </Link>
          </p>
          {id && (
            <div className="form-actions">
              <button type="button" className="danger-btn" onClick={removeSet}>
                Удалить подборку
              </button>
            </div>
          )}
        </>
      )}
      {ready && birds.length > 0 && (
        <form id="set-form" className="bird-form" onSubmit={(event) => void onSubmit(event)}>
          <label className="field">
            <span className="is-required">Тема</span>
            <input
              className={theme.trim() ? 'is-valid' : undefined}
              value={theme}
              onChange={(event) => setTheme(event.target.value)}
              placeholder="Птицы островов"
              autoFocus={!id}
              aria-required="true"
            />
          </label>
          <div className="block">
            <h2 className="is-required">Виды</h2>
            <p className="lede">
              {tabs.length > 1
                ? 'Отметьте хотя бы одну карточку. Вкладки — это отряды, выбор с разных вкладок сохраняется. Порядок выбора задаёт цвета ареалов на карте.'
                : 'Отметьте хотя бы одну карточку. Порядок выбора задаёт цвета ареалов на карте.'}
            </p>
            {tabs.length > 1 && (
              <div className="order-tabs" role="tablist" aria-label="Отряды">
                {tabs.map((tab) => {
                  const picked = tab.birds.filter((bird) => birdIds.includes(bird.id)).length
                  const current = tab.key === activeTab?.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={current}
                      className={current ? 'order-tab is-on' : 'order-tab'}
                      onClick={() => setChosenTab(tab.key)}
                    >
                      <span className={tab.latin ? 'latin' : undefined}>{tab.title}</span>
                      {picked > 0 && <span className="order-tab-picked">{picked}</span>}
                    </button>
                  )
                })}
              </div>
            )}
            <ul
              className={birdIds.length > 0 ? 'pick-list is-required-box is-valid' : 'pick-list is-required-box'}
              role={tabs.length > 1 ? 'tabpanel' : undefined}
            >
              {(activeTab?.birds ?? birds).map((bird) => {
                const checked = birdIds.includes(bird.id)
                const color = checked ? speciesColor(birdIds.indexOf(bird.id)) : undefined
                return (
                  <li key={bird.id}>
                    <label className={checked ? 'pick-row is-on' : 'pick-row'}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBird(bird.id)}
                      />
                      <BirdPhoto blob={bird.images[0]} small />
                      <span className="species-copy">
                        <BirdNames bird={bird} mark={color} />
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </div>
          {error && <p className="field-error">{error}</p>}
          <div className="form-actions">
            <button type="submit" className="primary-btn" disabled={saving}>
              Сохранить
            </button>
            <span className="set-card-meta">{speciesCountLabel(birdIds.length)}</span>
            {id && (
              <button type="button" className="danger-btn" onClick={removeSet}>
                Удалить подборку
              </button>
            )}
          </div>
        </form>
      )}
      {error && birds.length === 0 && <p className="field-error">{error}</p>}
    </PageFrame>
  )
}

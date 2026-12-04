import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { clearLocalCards, loadBirdList, localCardsJson } from '../birds/storage'
import {
  defaultSpeciesSort,
  hasRussianName,
  sortBirds,
  sortOrders,
} from '../birds/listSort'
import type { LatinPlace, OrderMode, SortDirection, SpeciesMode, SpeciesScope, SpeciesSort } from '../birds/listSort'
import { birdTitle } from '../birds/types'
import type { BirdSummary } from '../birds/types'
import { CardPreview } from '../components/CardPreview'
import { NameNote } from '../components/NameNote'
import { PageFrame } from '../components/PageFrame'

function addedOn(timestamp: number) {
  return new Date(timestamp).toLocaleDateString('ru', { day: 'numeric', month: 'short', year: 'numeric' })
}

function foldRank(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru')
}

interface FamilySection {
  key: string
  russian: string
  latin: string
  count: number
  cards: BirdSummary[]
}

interface OrderSection {
  key: string
  russian: string
  latin: string
  count: number
  pending: BirdSummary[]
  families: FamilySection[]
}

function groupByOrder(cards: BirdSummary[]) {
  const unsorted: BirdSummary[] = []
  const orders = new Map<string, OrderSection & { familyMap: Map<string, FamilySection> }>()
  for (const bird of cards) {
    const key = foldRank(bird.orderLatin) || foldRank(bird.orderRussian)
    if (!key) {
      unsorted.push(bird)
      continue
    }
    let section = orders.get(key)
    if (!section) {
      section = {
        key,
        russian: bird.orderRussian.trim(),
        latin: bird.orderLatin.trim(),
        count: 0,
        pending: [],
        families: [],
        familyMap: new Map(),
      }
      orders.set(key, section)
    } else {
      if (!section.russian && bird.orderRussian.trim()) section.russian = bird.orderRussian.trim()
      if (!section.latin && bird.orderLatin.trim()) section.latin = bird.orderLatin.trim()
    }
    section.count += 1
    const familyKey = foldRank(bird.familyLatin) || foldRank(bird.familyRussian)
    if (!familyKey) {
      section.pending.push(bird)
      continue
    }
    const family = section.familyMap.get(familyKey)
    if (family) {
      family.cards.push(bird)
      family.count += 1
      if (!family.russian && bird.familyRussian.trim()) family.russian = bird.familyRussian.trim()
      if (!family.latin && bird.familyLatin.trim()) family.latin = bird.familyLatin.trim()
      continue
    }
    section.familyMap.set(familyKey, {
      key: familyKey,
      russian: bird.familyRussian.trim(),
      latin: bird.familyLatin.trim(),
      count: 1,
      cards: [bird],
    })
  }
  const sections = [...orders.values()].map(({ familyMap, ...section }) => ({
    ...section,
    families: sortOrders([...familyMap.values()], 'name', 'asc'),
  }))
  return { unsorted, sections }
}

function CardTile({ bird }: { bird: BirdSummary }) {
  const title = birdTitle(bird)
  const namedInRussian = bird.russianName.trim().length > 0
  return (
    <li>
      <Link className="bird-card" to={`/birds/${bird.id}`}>
        <CardPreview images={bird.images} regionIds={bird.rangeRegionIds} view={bird.rangeView} />
        <span className="bird-card-body">
          <NameNote
            className={namedInRussian ? 'bird-card-title' : 'bird-card-title latin'}
            name={title}
            etymology={namedInRussian ? bird.russianEtymology : bird.latinEtymology}
          />
          {bird.alternativeNames.length > 0 && (
            <span className="bird-card-alts">
              {bird.alternativeNames.map((item, index) => (
                <span key={`${index}-${item.name}`}>
                  {index > 0 && ', '}
                  <NameNote name={item.name} etymology={item.etymology} title="Альтернативные названия" />
                </span>
              ))}
            </span>
          )}
          {namedInRussian && <NameNote className="latin" name={bird.latinName} etymology={bird.latinEtymology} />}
          <span className="bird-card-date">Добавлена {addedOn(bird.createdAt)}</span>
        </span>
      </Link>
    </li>
  )
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.left = '-9999px'
    document.body.append(area)
    area.select()
    const copied = document.execCommand('copy')
    area.remove()
    return copied
  }
}

export default function BirdListPage() {
  const [cards, setCards] = useState<BirdSummary[]>([])
  const [localCount, setLocalCount] = useState(0)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const [scope, setScope] = useState<SpeciesScope>('shared')
  const [sharedSort, setSharedSort] = useState<SpeciesSort>(defaultSpeciesSort)
  const [sectionSorts, setSectionSorts] = useState<Record<string, SpeciesSort>>({})
  const [orderMode, setOrderMode] = useState<OrderMode>('name')
  const [orderDirection, setOrderDirection] = useState<SortDirection>('asc')

  useEffect(() => {
    let cancelled = false
    void loadBirdList()
      .then((list) => {
        if (cancelled) return
        setCards(list.cards)
        setLocalCount(list.localCount)
        setReady(true)
      })
      .catch(() => {
        if (!cancelled) {
          setError('Не удалось открыть сохранённые карточки.')
          setReady(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  const grouped = useMemo(() => groupByOrder(cards), [cards])
  const sections = useMemo(
    () => sortOrders(grouped.sections, orderMode, orderDirection),
    [grouped.sections, orderDirection, orderMode],
  )
  const speciesSortable =
    grouped.unsorted.length > 1 || grouped.sections.some((section) => section.count > 1)
  const anyLatinOnly = cards.some((bird) => !hasRussianName(bird))

  function speciesSortFor(key: string) {
    if (scope === 'shared') return sharedSort
    return sectionSorts[key] ?? defaultSpeciesSort
  }

  function patchSectionSort(key: string, patch: Partial<SpeciesSort>) {
    setSectionSorts((current) => ({
      ...current,
      [key]: { ...(current[key] ?? defaultSpeciesSort), ...patch },
    }))
  }

  function toggleSection(key: string) {
    setClosed((current) => ({ ...current, [key]: !current[key] }))
  }

  async function copyJson() {
    setError('')
    setNotice('')
    const copied = await copyText(localCardsJson())
    if (!copied) {
      setError('Не удалось скопировать JSON.')
      return
    }
    const remove = window.confirm('JSON скопирован. Удалить эти карточки из памяти браузера?')
    if (!remove) {
      setNotice('JSON скопирован.')
      return
    }
    clearLocalCards()
    try {
      const list = await loadBirdList()
      setCards(list.cards)
      setLocalCount(list.localCount)
      setNotice('JSON скопирован, карточки из памяти браузера удалены.')
    } catch {
      setError('JSON скопирован, но список не удалось обновить.')
    }
  }

  return (
    <PageFrame title="Карточки птиц">
      <div className="sheet-head">
        <div>
          <p className="eyebrow">Птицы</p>
          <h1>Карточки</h1>
          <p className="lede">
            Новые и изменённые карточки хранятся в браузере. Порядок видов меняется внутри семейства, семейства остаются в своём отряде, а отряды выстраиваются отдельно.
          </p>
        </div>
        <div className="sheet-actions">
          {localCount > 0 && (
            <button type="button" className="ghost-btn" onClick={() => void copyJson()}>
              Скопировать JSON
            </button>
          )}
          <Link className="primary-btn" to="/birds/new">
            Новая карточка
          </Link>
        </div>
      </div>

      {error && <p className="field-error">{error}</p>}
      {notice && <p className="empty-note">{notice}</p>}
      {ready && !error && cards.length === 0 && (
        <p className="empty-note">Пока нет ни одной карточки. Для новой нужны латинское название и ареал на карте.</p>
      )}
      {cards.length > 0 && (speciesSortable || sections.length > 1) && (
        <div className="sort-panel">
          {speciesSortable && (
            <div className="sort-group">
              <p className="sort-caption">Внутри семейства</p>
              <div className="sort-row">
                <SortChoice
                  label="Область"
                  value={scope}
                  onChange={(value) => setScope(value as SpeciesScope)}
                  options={[
                    ['shared', 'Для всех отрядов'],
                    ['separate', 'В каждом отряде'],
                  ]}
                />
                {scope === 'shared' && (
                  <SpeciesSortFields
                    sort={sharedSort}
                    latinOnly={anyLatinOnly}
                    onChange={(patch) => setSharedSort((current) => ({ ...current, ...patch }))}
                  />
                )}
              </div>
            </div>
          )}
          {sections.length > 1 && (
            <div className="sort-group">
              <p className="sort-caption">Порядок отрядов</p>
              <div className="sort-row">
                <SortChoice
                  label="Признак"
                  value={orderMode}
                  onChange={(value) => setOrderMode(value as OrderMode)}
                  options={[
                    ['name', 'По алфавиту'],
                    ['count', 'По числу видов'],
                  ]}
                />
                <DirectionChoice value={orderDirection} onChange={setOrderDirection} />
              </div>
            </div>
          )}
        </div>
      )}
      {cards.length > 0 && (
        <div className="order-list">
          {grouped.unsorted.length > 0 && (
            <OrderBlock
              title="Без отряда"
              note="Указать отряд"
              count={grouped.unsorted.length}
              open={!closed.unsorted}
              onToggle={() => toggleSection('unsorted')}
            >
              {scope === 'separate' && grouped.unsorted.length > 1 && (
                <SectionSort
                  sort={speciesSortFor('unsorted')}
                  latinOnly={grouped.unsorted.some((bird) => !hasRussianName(bird))}
                  onChange={(patch) => patchSectionSort('unsorted', patch)}
                />
              )}
              <CardGrid cards={sortBirds(grouped.unsorted, speciesSortFor('unsorted'))} />
            </OrderBlock>
          )}
          {sections.map((section) => {
            const sort = speciesSortFor(section.key)
            const birds = [...section.pending, ...section.families.flatMap((family) => family.cards)]
            return (
              <OrderBlock
                key={section.key}
                title={section.russian || section.latin}
                latin={section.russian ? section.latin : ''}
                count={section.count}
                open={!closed[section.key]}
                onToggle={() => toggleSection(section.key)}
              >
                {scope === 'separate' && section.count > 1 && (
                  <SectionSort
                    sort={sort}
                    latinOnly={birds.some((bird) => !hasRussianName(bird))}
                    onChange={(patch) => patchSectionSort(section.key, patch)}
                  />
                )}
                <div className="family-list">
                  {section.pending.length > 0 && (
                    <OrderBlock
                      nested
                      title="Без семейства"
                      note="Указать семейство"
                      count={section.pending.length}
                      open={!closed[`${section.key}/pending`]}
                      onToggle={() => toggleSection(`${section.key}/pending`)}
                    >
                      <CardGrid cards={sortBirds(section.pending, sort)} />
                    </OrderBlock>
                  )}
                  {section.families.map((family) => (
                    <OrderBlock
                      key={family.key}
                      nested
                      title={family.russian || family.latin}
                      latin={family.russian ? family.latin : ''}
                      count={family.count}
                      open={!closed[`${section.key}/${family.key}`]}
                      onToggle={() => toggleSection(`${section.key}/${family.key}`)}
                    >
                      <CardGrid cards={sortBirds(family.cards, sort)} />
                    </OrderBlock>
                  ))}
                </div>
              </OrderBlock>
            )
          })}
        </div>
      )}
    </PageFrame>
  )
}

function CardGrid({ cards }: { cards: BirdSummary[] }) {
  return (
    <ul className="card-grid">
      {cards.map((bird) => (
        <CardTile key={bird.id} bird={bird} />
      ))}
    </ul>
  )
}

function OrderBlock({
  title,
  latin = '',
  note = '',
  count,
  open,
  onToggle,
  nested = false,
  children,
}: {
  title: string
  latin?: string
  note?: string
  count: number
  open: boolean
  onToggle: () => void
  nested?: boolean
  children: ReactNode
}) {
  return (
    <section className={nested ? 'order-section family-section' : 'order-section'}>
      <button type="button" className="order-toggle" aria-expanded={open} onClick={onToggle}>
        <span className="order-toggle-name">
          {note && <span className="order-note">{note}</span>}
          <span className={latin || note ? 'order-title' : 'order-title latin'}>{title}</span>
          {latin && <span className="latin order-latin">{latin}</span>}
          <span className="order-count">{count}</span>
        </span>
        <i className="order-chevron" aria-hidden="true" />
      </button>
      {open && children}
    </section>
  )
}

function SectionSort({
  sort,
  latinOnly,
  onChange,
}: {
  sort: SpeciesSort
  latinOnly: boolean
  onChange: (patch: Partial<SpeciesSort>) => void
}) {
  return (
    <div className="sort-row section-sort">
      <SpeciesSortFields sort={sort} latinOnly={latinOnly} onChange={onChange} />
    </div>
  )
}

function SpeciesSortFields({
  sort,
  latinOnly,
  onChange,
}: {
  sort: SpeciesSort
  latinOnly: boolean
  onChange: (patch: Partial<SpeciesSort>) => void
}) {
  return (
    <>
      <SortChoice
        label="Признак"
        value={sort.mode}
        onChange={(value) => onChange({ mode: value as SpeciesMode })}
        options={[
          ['date', 'По дате добавления'],
          ['name', 'По алфавиту'],
          ['places', 'По числу мест ареала'],
          ['alts', 'По числу альтернативных названий'],
        ]}
      />
      <DirectionChoice value={sort.direction} onChange={(value) => onChange({ direction: value })} />
      {latinOnly && (
        <SortChoice
          label="Только латынь"
          value={sort.latin}
          onChange={(value) => onChange({ latin: value as LatinPlace })}
          options={[
            ['mixed', 'В общем порядке'],
            ['first', 'В начале'],
            ['last', 'В конце'],
          ]}
        />
      )}
    </>
  )
}

function DirectionChoice({
  value,
  onChange,
}: {
  value: SortDirection
  onChange: (value: SortDirection) => void
}) {
  return (
    <SortChoice
      label="Направление"
      value={value}
      onChange={(next) => onChange(next as SortDirection)}
      options={[
        ['asc', 'По возрастанию'],
        ['desc', 'По убыванию'],
      ]}
    />
  )
}

function SortChoice({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: [string, string][]
  onChange: (value: string) => void
}) {
  return (
    <label className="sort-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([option, title]) => (
          <option key={option} value={option}>
            {title}
          </option>
        ))}
      </select>
    </label>
  )
}

import { useMemo, useState } from 'react'
import { speciesCountLabel } from '../birds/sets'
import { SECTION_TITLE } from '../kinds'
import type { ReactNode } from 'react'
import type { PlaceRegion, PoliticalRegion, Region, RegionKind } from '../kinds'

interface RegionPanelProps {
  continents: PoliticalRegion[]
  countries: PoliticalRegion[]
  places: PlaceRegion[]
  selectedIds: string[]
  onToggle: (id: string) => void
  onClear: () => void
  variant?: 'atlas' | 'embedded'
  headerExtra?: ReactNode
  speciesCounts?: Map<string, number>
  kindCounts?: Partial<Record<RegionKind, number>>
}

function normalize(value: string) {
  return value.trim().toLocaleLowerCase('ru').replaceAll('ё', 'е')
}

function byName(a: { name: string }, b: { name: string }) {
  return a.name.localeCompare(b.name, 'ru')
}

function pinKnown(items: Region[], counts?: Map<string, number>) {
  if (!counts) return items
  const known: Region[] = []
  const rest: Region[] = []
  for (const item of items) ((counts.get(item.id) ?? 0) > 0 ? known : rest).push(item)
  return [...known, ...rest]
}

function SpeciesCount({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span className="count" title={speciesCountLabel(count)}>
      {count}
    </span>
  )
}

export function RegionPanel({
  continents,
  countries,
  places,
  selectedIds,
  onToggle,
  onClear,
  variant = 'atlas',
  headerExtra,
  speciesCounts,
  kindCounts,
}: RegionPanelProps) {
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Record<RegionKind, boolean>>({
    continent: false,
    country: false,
    place: false,
  })

  const byId = useMemo(() => {
    const map = new Map<string, Region>()
    for (const region of [...continents, ...countries, ...places]) map.set(region.id, region)
    return map
  }, [continents, countries, places])

  const selected = useMemo(() => new Set(selectedIds), [selectedIds])
  const tags = selectedIds.flatMap((id) => {
    const region = byId.get(id)
    return region ? [region] : []
  })

  const needle = normalize(query)
  const sections: Array<{
    kind: RegionKind
    items: Region[]
    note?: string
  }> = [
    { kind: 'continent', items: pinKnown(continents, speciesCounts) },
    {
      kind: 'place',
      items: pinKnown([...places].sort(byName), speciesCounts),
      note: 'Контуры мест схематичные — это узнаваемые пределы, не государственные границы.',
    },
    { kind: 'country', items: pinKnown(countries, speciesCounts) },
  ]

  const groups = sections.map((section) => ({
    ...section,
    visible: needle ? section.items.filter((item) => normalize(item.name).includes(needle)) : section.items,
  }))
  const visibleCount = groups.reduce((sum, group) => sum + group.visible.length, 0)

  return (
    <aside className={variant === 'embedded' ? 'panel panel-embedded' : 'panel'}>
      <header className="panel-head">
        {variant === 'embedded' ? (
          <>
            <p className="eyebrow">Ареал</p>
            <h2>Где встречается</h2>
            <p className="lede">Отметьте регионы этой карточки. Контуры мест схематичные.</p>
          </>
        ) : (
          <>
            <div className="panel-nav">
              <p className="eyebrow">Атлас</p>
              {headerExtra}
            </div>
            <h1>География мира</h1>
            <p className="lede">
              Отметьте регионы в списке — они закрасятся на карте. Тип виден по цвету заливки.
            </p>
          </>
        )}
      </header>

      <div className="tag-cloud">
        <div className="tag-cloud-head">
          <span>Выбранные регионы</span>
          {tags.length > 0 && (
            <button type="button" className="text-btn" onClick={onClear}>
              Очистить
            </button>
          )}
        </div>
        {tags.length === 0 ? (
          <p className="tag-empty">Здесь соберётся общее облако выбранных зон.</p>
        ) : (
          <div className="tags">
            {tags.map((tag) => (
              <span key={tag.id} className={`tag tag-${tag.kind}`}>
                {tag.name}
                <SpeciesCount count={speciesCounts?.get(tag.id) ?? 0} />
                <button
                  type="button"
                  aria-label={`Исключить ${tag.name}`}
                  title="Убрать"
                  onClick={() => onToggle(tag.id)}
                >
                  <CrossIcon />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="search">
        <SearchIcon />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Поиск по названию"
          aria-label="Поиск по названию"
          autoComplete="off"
        />
        {query && (
          <button type="button" className="search-clear" aria-label="Сбросить поиск" onClick={() => setQuery('')}>
            <CrossIcon />
          </button>
        )}
      </div>

      <div className="panel-scroll">
        {needle && visibleCount === 0 && <p className="search-empty">Ничего не найдено</p>}
        {groups.map((group) => {
          if (needle && group.visible.length === 0) return null
          const expanded = needle ? true : !collapsed[group.kind]
          const selectedCount = group.items.filter((item) => selected.has(item.id)).length
          return (
            <section key={group.kind} className="section" data-kind={group.kind}>
              <button
                type="button"
                className="section-head"
                aria-expanded={expanded}
                aria-controls={`section-${group.kind}`}
                onClick={() =>
                  setCollapsed((current) => ({ ...current, [group.kind]: !current[group.kind] }))
                }
              >
                <Chevron open={expanded} />
                <i className={`swatch swatch-${group.kind}`} />
                <span>{SECTION_TITLE[group.kind]}</span>
                <SpeciesCount count={kindCounts?.[group.kind] ?? 0} />
                {selectedCount > 0 && <span className="badge">{selectedCount}</span>}
              </button>
              {expanded && (
                <>
                  <ul className="rows" id={`section-${group.kind}`}>
                    {group.visible.map((region) => {
                      const checked = selected.has(region.id)
                      return (
                        <li key={region.id}>
                          <label className="row">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => onToggle(region.id)}
                            />
                            <span>{region.name}</span>
                            <SpeciesCount count={speciesCounts?.get(region.id) ?? 0} />
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                  {group.note && <p className="section-note">{group.note}</p>}
                </>
              )}
            </section>
          )
        })}
      </div>
    </aside>
  )
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg className={open ? 'chev is-open' : 'chev'} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4.5 6.2 8 9.8 11.5 6.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg className="search-icon" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="7" cy="7" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10.2 10.2 13.2 13.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function CrossIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

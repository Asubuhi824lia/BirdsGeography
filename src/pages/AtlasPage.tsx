import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { RegionPanel } from '../components/RegionPanel'
import { WorldMap } from '../components/WorldMap'
import { CONTINENTS, PLACES, countryRegions, regionsByIds } from '../data/catalog'

export default function AtlasPage() {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const selected = useMemo(() => regionsByIds(selectedIds), [selectedIds])

  function toggle(id: string) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  return (
    <main className="app">
      <RegionPanel
        continents={CONTINENTS}
        countries={countryRegions}
        places={PLACES}
        selectedIds={selectedIds}
        onToggle={toggle}
        onClear={() => setSelectedIds([])}
        headerExtra={
          <span className="panel-links">
            <Link className="text-link" to="/">
              Подборки
            </Link>
            <Link className="text-link" to="/birds">
              Карточки
            </Link>
          </span>
        }
      />
      <WorldMap selected={selected} />
    </main>
  )
}

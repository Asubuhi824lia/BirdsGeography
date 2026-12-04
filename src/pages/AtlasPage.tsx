import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { speciesStats } from '../birds/atlasStats'
import { loadBirdList } from '../birds/storage'
import type { BirdSummary } from '../birds/types'
import { RegionPanel } from '../components/RegionPanel'
import { WorldMap } from '../components/WorldMap'
import { CONTINENTS, PLACES, countryRegions, regionsByIds } from '../data/catalog'

export default function AtlasPage() {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [birds, setBirds] = useState<BirdSummary[]>([])
  const selected = useMemo(() => regionsByIds(selectedIds), [selectedIds])
  const stats = useMemo(() => speciesStats(birds), [birds])

  useEffect(() => {
    let cancelled = false
    void loadBirdList()
      .then((list) => {
        if (!cancelled) setBirds(list.cards)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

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
        speciesCounts={stats.byRegion}
        kindCounts={stats.byKind}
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
      <WorldMap selected={selected} regionCounts={stats.byRegion} />
    </main>
  )
}

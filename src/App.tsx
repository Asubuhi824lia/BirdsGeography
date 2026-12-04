import { useMemo, useState } from 'react'
import { RegionPanel } from './components/RegionPanel'
import { WorldMap } from './components/WorldMap'
import { CONTINENTS } from './data/continents'
import { PLACES } from './data/places'
import { countryRegions } from './data/world'
import type { Region } from './kinds'

const catalog = new Map<string, Region>(
  [...CONTINENTS, ...countryRegions, ...PLACES].map((region) => [region.id, region]),
)

export default function App() {
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const selected = useMemo(
    () =>
      selectedIds.flatMap((id) => {
        const region = catalog.get(id)
        return region ? [region] : []
      }),
    [selectedIds],
  )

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
      />
      <WorldMap selected={selected} />
    </main>
  )
}

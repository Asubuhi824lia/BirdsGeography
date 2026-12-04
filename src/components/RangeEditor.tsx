import { useMemo } from 'react'
import { CONTINENTS, PLACES, countryRegions, regionsByIds } from '../data/catalog'
import { RegionPanel } from './RegionPanel'
import { WorldMap } from './WorldMap'

export function RangeEditor({
  selectedIds,
  onToggle,
  onClear,
}: {
  selectedIds: string[]
  onToggle: (id: string) => void
  onClear: () => void
}) {
  const selected = useMemo(() => regionsByIds(selectedIds), [selectedIds])

  return (
    <div className="range-editor">
      <RegionPanel
        variant="embedded"
        continents={CONTINENTS}
        countries={countryRegions}
        places={PLACES}
        selectedIds={selectedIds}
        onToggle={onToggle}
        onClear={onClear}
      />
      <WorldMap selected={selected} focusSelection />
    </div>
  )
}

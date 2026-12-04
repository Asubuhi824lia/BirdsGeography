import { useMemo } from 'react'
import type { RangeView } from '../birds/types'
import { CONTINENTS, PLACES, countryRegions, regionsByIds } from '../data/catalog'
import { RegionPanel } from './RegionPanel'
import { WorldMap } from './WorldMap'

export function RangeEditor({
  selectedIds,
  savedView = null,
  onToggle,
  onClear,
  onSaveView,
  recallFrame = false,
}: {
  selectedIds: string[]
  savedView?: RangeView | null
  onToggle: (id: string) => void
  onClear: () => void
  onSaveView: (view: RangeView) => void
  recallFrame?: boolean
}) {
  const selected = useMemo(() => regionsByIds(selectedIds), [selectedIds])

  return (
    <div className={selectedIds.length > 0 ? 'range-editor is-valid' : 'range-editor'}>
      <RegionPanel
        variant="embedded"
        continents={CONTINENTS}
        countries={countryRegions}
        places={PLACES}
        selectedIds={selectedIds}
        onToggle={onToggle}
        onClear={onClear}
      />
      <WorldMap
        selected={selected}
        focusSelection
        savedView={savedView}
        onSaveView={onSaveView}
        recallFrame={recallFrame}
      />
    </div>
  )
}

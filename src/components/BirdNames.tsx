import { birdTitle } from '../birds/types'
import type { BirdSummary } from '../birds/types'
import { NameNote } from './NameNote'

export function BirdNames({ bird, mark }: { bird: BirdSummary; mark?: string }) {
  const title = birdTitle(bird)
  const namedInRussian = bird.russianName.trim().length > 0
  return (
    <>
      <span className="species-title-line">
        {mark && <i className="species-dot" style={{ background: mark }} />}
        <NameNote
          className={namedInRussian ? 'bird-card-title' : 'bird-card-title latin'}
          name={title}
          etymology={namedInRussian ? bird.russianEtymology : bird.latinEtymology}
        />
      </span>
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
    </>
  )
}

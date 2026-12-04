import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listBirds } from '../birds/db'
import { birdTitle } from '../birds/types'
import type { BirdSummary } from '../birds/types'
import { PageFrame } from '../components/PageFrame'

export default function BirdListPage() {
  const [cards, setCards] = useState<BirdSummary[]>([])
  const [covers, setCovers] = useState<Record<string, string>>({})
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    void listBirds()
      .then((birds) => {
        if (cancelled) return
        setCards(birds)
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

  useEffect(() => {
    const next: Record<string, string> = {}
    for (const bird of cards) {
      if (bird.cover) next[bird.id] = URL.createObjectURL(bird.cover)
    }
    setCovers(next)
    return () => {
      for (const url of Object.values(next)) URL.revokeObjectURL(url)
    }
  }, [cards])

  return (
    <PageFrame title="Карточки птиц">
      <div className="sheet-head">
        <div>
          <p className="eyebrow">Птицы</p>
          <h1>Карточки</h1>
          <p className="lede">Названия, фотографии и ареал на карте. Карточки хранятся в этом браузере.</p>
        </div>
        <Link className="primary-btn" to="/birds/new">
          Новая карточка
        </Link>
      </div>

      {error && <p className="field-error">{error}</p>}
      {ready && !error && cards.length === 0 && (
        <p className="empty-note">Пока нет ни одной карточки. Добавьте первую — достаточно латинского названия.</p>
      )}
      {cards.length > 0 && (
        <ul className="card-grid">
          {cards.map((bird) => {
            const title = birdTitle(bird)
            const namedInRussian = bird.russianName.trim().length > 0
            return (
              <li key={bird.id}>
                <Link className="bird-card" to={`/birds/${bird.id}`}>
                  {covers[bird.id] ? (
                    <img src={covers[bird.id]} alt="" />
                  ) : (
                    <span className="cover-empty">Нет фото</span>
                  )}
                  <span className="bird-card-body">
                    <span className={namedInRussian ? 'bird-card-title' : 'bird-card-title latin'}>{title}</span>
                    {namedInRussian && <span className="latin">{bird.latinName}</span>}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </PageFrame>
  )
}

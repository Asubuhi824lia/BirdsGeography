import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { clearLocalCards, loadBirdList, localCardsJson } from '../birds/storage'
import { birdTitle } from '../birds/types'
import type { BirdSummary } from '../birds/types'
import { PageFrame } from '../components/PageFrame'
import { RangeThumb } from '../components/RangeThumb'

function addedOn(timestamp: number) {
  return new Date(timestamp).toLocaleDateString('ru', { day: 'numeric', month: 'short', year: 'numeric' })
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
  const [covers, setCovers] = useState<Record<string, string>>({})
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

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
            Новые и изменённые карточки хранятся в браузере. Список показывает их вместе с остальными и сортирует по дате добавления.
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
      {cards.length > 0 && (
        <ul className="card-grid">
          {cards.map((bird) => {
            const title = birdTitle(bird)
            const namedInRussian = bird.russianName.trim().length > 0
            return (
              <li key={bird.id}>
                <Link className="bird-card" to={`/birds/${bird.id}`}>
                  <span className="bird-card-media">
                    {covers[bird.id] ? (
                      <img src={covers[bird.id]} alt="" />
                    ) : (
                      <span className="cover-empty">Нет фото</span>
                    )}
                    <RangeThumb regionIds={bird.rangeRegionIds} view={bird.rangeView} />
                  </span>
                  <span className="bird-card-body">
                    <span className={namedInRussian ? 'bird-card-title' : 'bird-card-title latin'}>{title}</span>
                    {bird.alternativeNames.length > 0 && (
                      <span className="bird-card-alts" title="Альтернативные названия">
                        {bird.alternativeNames.join(', ')}
                      </span>
                    )}
                    {namedInRussian && <span className="latin">{bird.latinName}</span>}
                    <span className="bird-card-date">Добавлена {addedOn(bird.createdAt)}</span>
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

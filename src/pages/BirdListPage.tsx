import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { clearLocalCards, loadBirdList, localCardsJson } from '../birds/storage'
import { birdTitle } from '../birds/types'
import type { BirdSummary } from '../birds/types'
import { CardPreview } from '../components/CardPreview'
import { NameNote } from '../components/NameNote'
import { PageFrame } from '../components/PageFrame'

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
          })}
        </ul>
      )}
    </PageFrame>
  )
}

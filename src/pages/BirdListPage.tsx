import { useEffect, useMemo, useState } from 'react'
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

function foldOrder(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru')
}

interface OrderSection {
  key: string
  russian: string
  latin: string
  cards: BirdSummary[]
}

function groupByOrder(cards: BirdSummary[]) {
  const unsorted: BirdSummary[] = []
  const orders = new Map<string, OrderSection>()
  for (const bird of cards) {
    const latin = foldOrder(bird.orderLatin)
    const russian = foldOrder(bird.orderRussian)
    const key = latin || russian
    if (!key) {
      unsorted.push(bird)
      continue
    }
    const section = orders.get(key)
    if (section) {
      section.cards.push(bird)
      if (!section.russian && bird.orderRussian.trim()) section.russian = bird.orderRussian.trim()
      if (!section.latin && bird.orderLatin.trim()) section.latin = bird.orderLatin.trim()
      continue
    }
    orders.set(key, {
      key,
      russian: bird.orderRussian.trim(),
      latin: bird.orderLatin.trim(),
      cards: [bird],
    })
  }
  const sections = [...orders.values()].sort((a, b) => {
    const left = a.russian || a.latin
    const right = b.russian || b.latin
    return left.localeCompare(right, 'ru')
  })
  return { unsorted, sections }
}

function CardTile({ bird }: { bird: BirdSummary }) {
  const title = birdTitle(bird)
  const namedInRussian = bird.russianName.trim().length > 0
  return (
    <li>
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
  const [closed, setClosed] = useState<Record<string, boolean>>({})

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

  const grouped = useMemo(() => groupByOrder(cards), [cards])
  const showOrderSections = grouped.sections.length > 1

  function toggleSection(key: string) {
    setClosed((current) => ({ ...current, [key]: !current[key] }))
  }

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
            Новые и изменённые карточки хранятся в браузере. Список собирает их по отрядам, а внутри отряда оставляет порядок по дате добавления.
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
        <div className="order-list">
          {grouped.unsorted.length > 0 && (
            <OrderBlock
              title="Без отряда"
              note="Для разбора"
              count={grouped.unsorted.length}
              open={!closed.unsorted}
              onToggle={() => toggleSection('unsorted')}
              cards={grouped.unsorted}
            />
          )}
          {showOrderSections &&
            grouped.sections.map((section) => (
              <OrderBlock
                key={section.key}
                title={section.russian || section.latin}
                latin={section.russian ? section.latin : ''}
                count={section.cards.length}
                open={!closed[section.key]}
                onToggle={() => toggleSection(section.key)}
                cards={section.cards}
              />
            ))}
          {!showOrderSections && grouped.sections.some((section) => section.cards.length > 0) && (
            <ul className="card-grid">
              {grouped.sections.flatMap((section) => section.cards).map((bird) => (
                <CardTile key={bird.id} bird={bird} />
              ))}
            </ul>
          )}
        </div>
      )}
    </PageFrame>
  )
}

function OrderBlock({
  title,
  latin = '',
  note = '',
  count,
  open,
  onToggle,
  cards,
}: {
  title: string
  latin?: string
  note?: string
  count: number
  open: boolean
  onToggle: () => void
  cards: BirdSummary[]
}) {
  return (
    <section className="order-section">
      <button type="button" className="order-toggle" aria-expanded={open} onClick={onToggle}>
        <span className="order-toggle-name">
          {note && <span className="order-note">{note}</span>}
          <span className={latin || note ? 'order-title' : 'order-title latin'}>{title}</span>
          {latin && <span className="latin order-latin">{latin}</span>}
          <span className="order-count">{count}</span>
        </span>
        <i className="order-chevron" aria-hidden="true" />
      </button>
      {open && (
        <ul className="card-grid">
          {cards.map((bird) => (
            <CardTile key={bird.id} bird={bird} />
          ))}
        </ul>
      )}
    </section>
  )
}

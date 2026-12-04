import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getBird } from '../birds/storage'
import { birdTitle } from '../birds/types'
import type { BirdCard } from '../birds/types'
import { PageFrame } from '../components/PageFrame'
import { WorldMap } from '../components/WorldMap'
import { regionsByIds } from '../data/catalog'

export default function BirdViewPage() {
  const { id = '' } = useParams()
  const [record, setRecord] = useState<{ id: string; bird: BirdCard | null } | null>(null)
  const [urls, setUrls] = useState<string[]>([])
  const [picked, setPicked] = useState({ id: '', index: 0 })
  const [error, setError] = useState<{ id: string; message: string } | null>(null)
  const bird = record?.id === id ? record.bird : null
  const ready = record?.id === id || error?.id === id
  const message = error?.id === id ? error.message : ''
  const active = picked.id === (bird?.id ?? '') ? picked.index : 0

  useEffect(() => {
    let cancelled = false
    void getBird(id)
      .then((card) => {
        if (cancelled) return
        setRecord({ id, bird: card })
      })
      .catch(() => {
        if (!cancelled) setError({ id, message: 'Не удалось открыть карточку.' })
      })
    return () => {
      cancelled = true
    }
  }, [id])

  useEffect(() => {
    if (!bird) return
    const next = bird.images.map((image) => URL.createObjectURL(image.blob))
    setUrls(next)
    return () => {
      for (const url of next) URL.revokeObjectURL(url)
    }
  }, [bird])

  const range = useMemo(() => regionsByIds(bird?.rangeRegionIds ?? []), [bird])
  const title = bird ? birdTitle(bird) : 'Карточка'
  const namedInRussian = Boolean(bird?.russianName.trim())
  const titleEtymology = bird ? (namedInRussian ? bird.russianEtymology : bird.latinEtymology) : ''

  return (
    <PageFrame title={bird ? title : 'Карточка'}>
      <p className="back-line">
        <Link className="text-link" to="/birds">
          Все карточки
        </Link>
      </p>
      {message && <p className="field-error">{message}</p>}
      {!ready && !message && <p className="empty-note">Загрузка…</p>}
      {ready && !message && !bird && <p className="empty-note">Такой карточки нет.</p>}
      {bird && (
        <>
          <div className="sheet-head is-top">
            <div>
              <p className="eyebrow">Карточка</p>
              {(bird.orderRussian || bird.orderLatin) && (
                <p className="card-order">
                  {bird.orderRussian && <span>{bird.orderRussian}</span>}
                  {bird.orderLatin && <span className="latin">{bird.orderLatin}</span>}
                </p>
              )}
              {(bird.familyRussian || bird.familyLatin) && (
                <p className="card-order card-family">
                  {bird.familyRussian && <span>{bird.familyRussian}</span>}
                  {bird.familyLatin && <span className="latin">{bird.familyLatin}</span>}
                </p>
              )}
              <h1 className={namedInRussian ? undefined : 'latin'}>{title}</h1>
              {titleEtymology && <p className="etymology">{titleEtymology}</p>}
              {namedInRussian && <p className="latin lede">{bird.latinName}</p>}
              {namedInRussian && bird.latinEtymology && <p className="etymology">{bird.latinEtymology}</p>}
              {bird.alternativeNames.length > 0 && (
                <div className="alt-names">
                  <p>Другие названия</p>
                  {bird.alternativeNames.map((item, index) => (
                    <p className="alt-entry" key={`${index}-${item.name}`}>
                      {item.name}
                      {item.etymology && <span className="etymology">{item.etymology}</span>}
                    </p>
                  ))}
                </div>
              )}
            </div>
            <Link className="primary-btn" to={`/birds/${bird.id}/edit`}>
              Изменить
            </Link>
          </div>

          <section className="block">
            <h2>Галерея</h2>
            {bird.images.length === 0 ? (
              <p className="empty-note">Изображений нет.</p>
            ) : urls[active] ? (
              <div className="viewer">
                <img src={urls[active]} alt={title} />
                {urls.length > 1 && (
                  <ul className="viewer-thumbs">
                    {urls.map((url, index) => (
                      <li key={url}>
                        <button
                          type="button"
                          className={index === active ? 'is-active' : undefined}
                          aria-label={`Изображение ${index + 1}`}
                          onClick={() => setPicked({ id: bird.id, index })}
                        >
                          <img src={url} alt="" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </section>

          <section className="block">
            <h2>Ареал</h2>
            {bird.rangeDescription ? (
              <div className="range-text">
                {bird.rangeDescription.split(/\r?\n/).map((paragraph, index) => (
                  <p key={index}>{paragraph || '\u00a0'}</p>
                ))}
              </div>
            ) : (
              <p className="empty-note">Текстового описания нет.</p>
            )}
            {range.length > 0 ? (
              <ul className="tags range-tags">
                {range.map((region) => (
                  <li key={region.id} className={`tag tag-static tag-${region.kind}`}>
                    {region.name}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-note">На карте ареал не отмечен.</p>
            )}
            <div className="range-view">
              <WorldMap selected={range} focusSelection savedView={bird.rangeView} recallFrame />
            </div>
          </section>
        </>
      )}
    </PageFrame>
  )
}

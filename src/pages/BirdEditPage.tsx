import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { deleteBird, getBird, saveBird } from '../birds/storage'
import type { RangeView } from '../birds/types'
import { GalleryField } from '../components/GalleryField'
import type { GalleryItem } from '../components/GalleryField'
import { PageFrame } from '../components/PageFrame'
import { RangeEditor } from '../components/RangeEditor'
import { StressMarks } from '../components/StressMarks'

export default function BirdEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const editing = Boolean(id)
  const [ready, setReady] = useState(!editing)
  const [missing, setMissing] = useState(false)
  const [latinName, setLatinName] = useState('')
  const [russianName, setRussianName] = useState('')
  const [alternatives, setAlternatives] = useState<string[]>([])
  const [images, setImages] = useState<GalleryItem[]>([])
  const [rangeRegionIds, setRangeRegionIds] = useState<string[]>([])
  const [rangeDescription, setRangeDescription] = useState('')
  const [rangeView, setRangeView] = useState<RangeView | null>(null)
  const [createdAt, setCreatedAt] = useState<number | undefined>(undefined)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    void getBird(id)
      .then((bird) => {
        if (cancelled) return
        if (!bird) {
          setMissing(true)
          setReady(true)
          return
        }
        setLatinName(bird.latinName)
        setRussianName(bird.russianName)
        setAlternatives(bird.alternativeNames)
        setImages(bird.images.map((image) => ({ id: image.id, blob: image.blob })))
        setRangeRegionIds(bird.rangeRegionIds)
        setRangeDescription(bird.rangeDescription)
        setRangeView(bird.rangeView)
        setCreatedAt(bird.createdAt)
        setReady(true)
      })
      .catch(() => {
        if (!cancelled) {
          setError('Не удалось открыть карточку.')
          setReady(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [id])

  function toggleRegion(regionId: string) {
    setRangeRegionIds((current) =>
      current.includes(regionId) ? current.filter((item) => item !== regionId) : [...current, regionId],
    )
    setRangeView(null)
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const latin = latinName.trim()
    if (!latin) {
      setError('Укажите латинское название.')
      return
    }
    if (rangeRegionIds.length === 0) {
      setError('Укажите ареал на карте.')
      return
    }
    setSaving(true)
    setError('')
    const cardId = id ?? crypto.randomUUID()
    try {
      await saveBird({
        id: cardId,
        latinName: latin,
        russianName: russianName.trim(),
        alternativeNames: alternatives.map((name) => name.trim()).filter(Boolean),
        images: images.map((image) => ({ id: image.id, blob: image.blob })),
        rangeRegionIds,
        rangeDescription: rangeDescription.trim(),
        rangeView,
        createdAt,
      })
      navigate(`/birds/${cardId}`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось сохранить карточку.')
      setSaving(false)
    }
  }

  async function removeCard() {
    if (!id) return
    if (!window.confirm('Удалить эту карточку?')) return
    try {
      await deleteBird(id)
      navigate('/birds')
    } catch {
      setError('Не удалось удалить карточку.')
    }
  }

  return (
    <PageFrame title={editing ? 'Редактирование карточки' : 'Новая карточка'}>
      <p className="back-line">
        <Link className="text-link" to={id ? `/birds/${id}` : '/birds'}>
          {id ? 'К карточке' : 'Все карточки'}
        </Link>
      </p>
      <div className="sheet-head">
        <div>
          <p className="eyebrow">Птицы</p>
          <h1>{editing ? 'Редактирование' : 'Новая карточка'}</h1>
        </div>
      </div>

      {!ready && <p className="empty-note">Загрузка…</p>}
      {missing && <p className="empty-note">Такой карточки нет.</p>}
      {ready && !missing && (
        <>
          <form id="bird-form" className="bird-form" onSubmit={(event) => void onSubmit(event)}>
            <label className="field">
              <span>Латинское название</span>
              <input
                value={latinName}
                onChange={(event) => setLatinName(event.target.value)}
                required
                autoComplete="off"
                className="latin"
                placeholder="Turdus merula"
                aria-invalid={error === 'Укажите латинское название.' || undefined}
              />
            </label>
            <div className="field">
              <label>
                <span>Основное русское название</span>
                <input
                  value={russianName}
                  onChange={(event) => setRussianName(event.target.value)}
                  autoComplete="off"
                  placeholder="Чёрный дрозд"
                />
              </label>
              <StressMarks value={russianName} onChange={setRussianName} hint />
            </div>
            <fieldset className="field">
              <legend>Другие русские названия</legend>
              {alternatives.map((name, index) => (
                <div className="alt-row" key={index}>
                  <input
                    value={name}
                    aria-label={`Альтернативное название ${index + 1}`}
                    autoComplete="off"
                    onChange={(event) =>
                      setAlternatives((current) =>
                        current.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)),
                      )
                    }
                  />
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => setAlternatives((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    Убрать
                  </button>
                  <StressMarks
                    value={name}
                    onChange={(next) =>
                      setAlternatives((current) => current.map((item, itemIndex) => (itemIndex === index ? next : item)))
                    }
                  />
                </div>
              ))}
              <button type="button" className="ghost-btn" onClick={() => setAlternatives((current) => [...current, ''])}>
                Добавить название
              </button>
            </fieldset>
            <div className="field">
              <span>Галерея</span>
              <GalleryField items={images} onChange={setImages} />
            </div>
            <label className="field">
              <span>Исходное описание ареала</span>
              <textarea
                value={rangeDescription}
                onChange={(event) => setRangeDescription(event.target.value)}
                rows={4}
                placeholder="Как ареал описан в источнике"
              />
            </label>
          </form>

          <section className="block">
            <h2>Ареал на карте</h2>
            <p className="lede">Нужен хотя бы один регион. Отметки относятся только к этой карточке и не меняют карту атласа.</p>
            <RangeEditor
              selectedIds={rangeRegionIds}
              savedView={rangeView}
              onToggle={toggleRegion}
              onClear={() => {
                setRangeRegionIds([])
                setRangeView(null)
              }}
              onSaveView={setRangeView}
              recallFrame={editing}
            />
          </section>

          {error && <p className="field-error">{error}</p>}
          <div className="form-actions">
            <button type="submit" form="bird-form" className="primary-btn" disabled={saving}>
              {saving ? 'Сохранение…' : 'Сохранить'}
            </button>
            <Link className="ghost-btn" to={id ? `/birds/${id}` : '/birds'}>
              Отмена
            </Link>
            {id && (
              <button type="button" className="danger-btn" onClick={() => void removeCard()}>
                Удалить карточку
              </button>
            )}
          </div>
        </>
      )}
    </PageFrame>
  )
}

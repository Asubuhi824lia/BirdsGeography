import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate, useParams } from 'react-router'
import { isCyrillicText, isLatinText, scriptState } from '../birds/script'
import { deleteBird, getBird, saveBird } from '../birds/storage'
import type { AlternativeName, RangeView } from '../birds/types'
import { GalleryField } from '../components/GalleryField'
import type { GalleryItem } from '../components/GalleryField'
import { PageFrame } from '../components/PageFrame'
import { ParagraphField } from '../components/ParagraphField'
import { RangeEditor } from '../components/RangeEditor'
import { StressMarks } from '../components/StressMarks'

export default function BirdEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const editing = Boolean(id)
  const [ready, setReady] = useState(!editing)
  const [missing, setMissing] = useState(false)
  const [latinName, setLatinName] = useState('')
  const [latinEtymology, setLatinEtymology] = useState('')
  const [russianName, setRussianName] = useState('')
  const [russianEtymology, setRussianEtymology] = useState('')
  const [orderLatin, setOrderLatin] = useState('')
  const [orderRussian, setOrderRussian] = useState('')
  const [familyLatin, setFamilyLatin] = useState('')
  const [familyRussian, setFamilyRussian] = useState('')
  const [alternatives, setAlternatives] = useState<AlternativeName[]>([])
  const [images, setImages] = useState<GalleryItem[]>([])
  const [rangeRegionIds, setRangeRegionIds] = useState<string[]>([])
  const [rangeDescription, setRangeDescription] = useState('')
  const [rangeView, setRangeView] = useState<RangeView | null>(null)
  const [createdAt, setCreatedAt] = useState<number | undefined>(undefined)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const latinRef = useRef<HTMLInputElement>(null)
  const rangeRef = useRef<HTMLElement>(null)
  const latinTone = scriptState(latinName, 'latin') || (attempted && !latinName.trim() ? 'is-invalid' : '')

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
        setLatinEtymology(bird.latinEtymology)
        setRussianName(bird.russianName)
        setRussianEtymology(bird.russianEtymology)
        setOrderLatin(bird.orderLatin)
        setOrderRussian(bird.orderRussian)
        setFamilyLatin(bird.familyLatin)
        setFamilyRussian(bird.familyRussian)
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

  function reveal(node: HTMLElement | null) {
    node?.scrollIntoView({ block: 'center' })
    if (node instanceof HTMLInputElement) node.focus()
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    flushSync(() => setAttempted(true))
    const latin = latinName.trim()
    if (!latin) {
      setError('Укажите латинское название.')
      reveal(latinRef.current)
      return
    }
    if (!isLatinText(latinName)) {
      setError('Латинское название можно записать только латиницей.')
      reveal(latinRef.current)
      return
    }
    if (russianName.trim() && !isCyrillicText(russianName)) {
      setError('Русское название можно записать только кириллицей.')
      reveal(event.currentTarget.querySelector<HTMLInputElement>('input.is-invalid'))
      return
    }
    if (orderLatin.trim() && !isLatinText(orderLatin)) {
      setError('Латинское название отряда можно записать только латиницей.')
      reveal(event.currentTarget.querySelector<HTMLInputElement>('input.is-invalid'))
      return
    }
    if (orderRussian.trim() && !isCyrillicText(orderRussian)) {
      setError('Русское название отряда можно записать только кириллицей.')
      reveal(event.currentTarget.querySelector<HTMLInputElement>('input.is-invalid'))
      return
    }
    if (familyLatin.trim() && !isLatinText(familyLatin)) {
      setError('Латинское название семейства можно записать только латиницей.')
      reveal(event.currentTarget.querySelector<HTMLInputElement>('input.is-invalid'))
      return
    }
    if (familyRussian.trim() && !isCyrillicText(familyRussian)) {
      setError('Русское название семейства можно записать только кириллицей.')
      reveal(event.currentTarget.querySelector<HTMLInputElement>('input.is-invalid'))
      return
    }
    if (alternatives.some((item) => item.name.trim() && !isCyrillicText(item.name))) {
      setError('Альтернативное название можно записать только кириллицей.')
      reveal(event.currentTarget.querySelector<HTMLInputElement>('input.is-invalid'))
      return
    }
    if (rangeRegionIds.length === 0) {
      setError('Укажите ареал на карте.')
      reveal(rangeRef.current)
      return
    }
    setSaving(true)
    setError('')
    const cardId = id ?? crypto.randomUUID()
    try {
      await saveBird({
        id: cardId,
        latinName: latin,
        latinEtymology: latinEtymology.trim(),
        russianName: russianName.trim(),
        russianEtymology: russianEtymology.trim(),
        orderLatin: orderLatin.trim(),
        orderRussian: orderRussian.trim(),
        familyLatin: familyLatin.trim(),
        familyRussian: familyRussian.trim(),
        alternativeNames: alternatives
          .map((item) => ({ name: item.name.trim(), etymology: item.etymology.trim() }))
          .filter((item) => item.name),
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
            <div className="field name-pair">
              <label className="name-field">
                <span className="is-required">Латинское название</span>
                <input
                  ref={latinRef}
                  value={latinName}
                  onChange={(event) => setLatinName(event.target.value)}
                  aria-required="true"
                  autoComplete="off"
                  className={`latin ${latinTone}`.trim()}
                  placeholder="Turdus merula"
                  aria-invalid={latinTone === 'is-invalid' || undefined}
                />
              </label>
              <label className="etymology-field is-secondary">
                <span>Этимология</span>
                <input
                  className="is-secondary"
                  value={latinEtymology}
                  onChange={(event) => setLatinEtymology(event.target.value)}
                  autoComplete="off"
                  placeholder="Откуда взялось название"
                />
              </label>
            </div>
            <div className="field name-pair">
              <label className="name-field">
                <span>Основное русское название</span>
                <input
                  className={scriptState(russianName, 'cyrillic')}
                  value={russianName}
                  onChange={(event) => setRussianName(event.target.value)}
                  autoComplete="off"
                  placeholder="Чёрный дрозд"
                  aria-invalid={scriptState(russianName, 'cyrillic') === 'is-invalid' || undefined}
                />
              </label>
              <StressMarks value={russianName} onChange={setRussianName} hint />
              <label className="etymology-field is-secondary">
                <span>Этимология</span>
                <input
                  className="is-secondary"
                  value={russianEtymology}
                  onChange={(event) => setRussianEtymology(event.target.value)}
                  autoComplete="off"
                  placeholder="Откуда взялось название"
                />
              </label>
            </div>
            <div className="field name-pair alt-names-field">
              <span className="order-caption">Другие русские названия</span>
              {alternatives.map((item, index) => (
                <div className="alt-row" key={index}>
                  <input
                    className={`alt-name ${scriptState(item.name, 'cyrillic')}`.trim()}
                    value={item.name}
                    aria-label={`Альтернативное название ${index + 1}`}
                    aria-invalid={scriptState(item.name, 'cyrillic') === 'is-invalid' || undefined}
                    autoComplete="off"
                    onChange={(event) =>
                      setAlternatives((current) =>
                        current.map((entry, itemIndex) =>
                          itemIndex === index ? { ...entry, name: event.target.value } : entry,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    className="ghost-btn alt-remove"
                    onClick={() => setAlternatives((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    Убрать
                  </button>
                  <StressMarks
                    value={item.name}
                    onChange={(next) =>
                      setAlternatives((current) =>
                        current.map((entry, itemIndex) => (itemIndex === index ? { ...entry, name: next } : entry)),
                      )
                    }
                  />
                  <input
                    className="etymology-input is-secondary"
                    value={item.etymology}
                    aria-label={`Этимология альтернативного названия ${index + 1}`}
                    autoComplete="off"
                    placeholder="Этимология"
                    onChange={(event) =>
                      setAlternatives((current) =>
                        current.map((entry, itemIndex) =>
                          itemIndex === index ? { ...entry, etymology: event.target.value } : entry,
                        ),
                      )
                    }
                  />
                </div>
              ))}
              <button
                type="button"
                className="ghost-btn alt-add"
                onClick={() => setAlternatives((current) => [...current, { name: '', etymology: '' }])}
              >
                Добавить название
              </button>
            </div>
            <section className="block">
              <h2>Классификация</h2>
            <div className="field name-pair order-pair">
              <span className="order-caption">Отряд</span>
              <label className="name-field">
                <span>Название на латыни</span>
                <input
                  value={orderLatin}
                  onChange={(event) => setOrderLatin(event.target.value)}
                  autoComplete="off"
                  className={`latin ${scriptState(orderLatin, 'latin')}`.trim()}
                  placeholder="Passeriformes"
                  aria-invalid={scriptState(orderLatin, 'latin') === 'is-invalid' || undefined}
                />
              </label>
              <label className="etymology-field">
                <span>Название на русском</span>
                <input
                  className={scriptState(orderRussian, 'cyrillic')}
                  value={orderRussian}
                  onChange={(event) => setOrderRussian(event.target.value)}
                  autoComplete="off"
                  placeholder="Воробьинообразные"
                  aria-invalid={scriptState(orderRussian, 'cyrillic') === 'is-invalid' || undefined}
                />
              </label>
            </div>
            <div className="field name-pair order-pair">
              <span className="order-caption">Семейство</span>
              <label className="name-field">
                <span>Название на латыни</span>
                <input
                  value={familyLatin}
                  onChange={(event) => setFamilyLatin(event.target.value)}
                  autoComplete="off"
                  className={`latin ${scriptState(familyLatin, 'latin')}`.trim()}
                  placeholder="Turdidae"
                  aria-invalid={scriptState(familyLatin, 'latin') === 'is-invalid' || undefined}
                />
              </label>
              <label className="etymology-field">
                <span>Название на русском</span>
                <input
                  className={scriptState(familyRussian, 'cyrillic')}
                  value={familyRussian}
                  onChange={(event) => setFamilyRussian(event.target.value)}
                  autoComplete="off"
                  placeholder="Дроздовые"
                  aria-invalid={scriptState(familyRussian, 'cyrillic') === 'is-invalid' || undefined}
                />
              </label>
            </div>
            </section>
            <div className="field">
              <span>Галерея</span>
              <GalleryField items={images} onChange={setImages} />
            </div>
          </form>

          <section className="block">
            <h2>Ареал</h2>
            <ParagraphField
              label="Исходное описание"
              value={rangeDescription}
              onChange={setRangeDescription}
              placeholder="Как ареал описан в источнике"
            />
            <div ref={rangeRef}>
              <h3 className="is-required">Ареал на карте</h3>
              <p className="lede">Нужен хотя бы один регион. Отметки относятся только к этой карточке и не меняют карту атласа.</p>
              <RangeEditor
                invalid={attempted && rangeRegionIds.length === 0}
                selectedIds={rangeRegionIds}
                savedView={rangeView}
                onToggle={toggleRegion}
                onClear={() => {
                  setRangeRegionIds([])
                  setRangeView(null)
                }}
                onSaveView={setRangeView}
                recallFrame
              />
            </div>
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

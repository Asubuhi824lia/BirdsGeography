import { useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { filesToBlobs } from '../birds/images'

const MAX_IMAGES = 24

export interface GalleryItem {
  id: string
  blob: Blob
}

export function GalleryField({
  items,
  onChange,
}: {
  items: GalleryItem[]
  onChange: (update: (current: GalleryItem[]) => GalleryItem[]) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const itemsRef = useRef(items)
  const onChangeRef = useRef(onChange)
  const depth = useRef(0)
  const [over, setOver] = useState(false)
  const [note, setNote] = useState('')
  const [urls, setUrls] = useState<Record<string, string>>({})

  useEffect(() => {
    itemsRef.current = items
    onChangeRef.current = onChange
  })

  useEffect(() => {
    const next: Record<string, string> = {}
    for (const item of items) next[item.id] = URL.createObjectURL(item.blob)
    setUrls(next)
    return () => {
      for (const url of Object.values(next)) URL.revokeObjectURL(url)
    }
  }, [items])

  async function addFiles(list: FileList | File[] | null | undefined) {
    const files = [...(list ?? [])].filter((file) => file.type.startsWith('image/'))
    if (files.length === 0) {
      setNote('Нужны файлы изображений.')
      return
    }
    const room = MAX_IMAGES - itemsRef.current.length
    if (room <= 0) {
      setNote(`В галерее уже ${MAX_IMAGES} изображений.`)
      return
    }
    const accepted = files.slice(0, room)
    const skipped = files.length - accepted.length
    const { blobs, failed } = await filesToBlobs(accepted)
    if (blobs.length === 0) {
      setNote('Не удалось прочитать изображения.')
      return
    }
    onChangeRef.current((current) => [
      ...current,
        ...blobs.map((blob) => {
        const id = crypto.randomUUID()
        return { id, blob }
      }),
    ])
    if (failed > 0) setNote('Не удалось прочитать некоторые изображения.')
    else if (skipped > 0) setNote(`Добавлены не все: в галерее не больше ${MAX_IMAGES} изображений.`)
    else setNote('')
  }

  function remove(id: string) {
    onChangeRef.current((current) => current.filter((image) => image.id !== id))
  }

  function onDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    depth.current += 1
    setOver(true)
  }

  function onDragLeave() {
    depth.current -= 1
    if (depth.current <= 0) {
      depth.current = 0
      setOver(false)
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    depth.current = 0
    setOver(false)
    void addFiles(event.dataTransfer.files)
  }

  useEffect(() => {
    function onWindowPaste(event: ClipboardEvent) {
      const target = event.target
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
      const files = [...(event.clipboardData?.files ?? [])].filter((file) => file.type.startsWith('image/'))
      if (files.length === 0) return
      event.preventDefault()
      void addFiles(files)
    }
    window.addEventListener('paste', onWindowPaste)
    return () => window.removeEventListener('paste', onWindowPaste)
  }, [])

  return (
    <div
      className={over ? 'gallery-drop is-over' : 'gallery-drop'}
      onDragEnter={onDragEnter}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      tabIndex={0}
      role="group"
      aria-label="Галерея изображений"
    >
      <p className="gallery-hint">
        Перетащите изображения сюда, вставьте из буфера или выберите файлы.
      </p>
      <button type="button" className="ghost-btn" onClick={() => inputRef.current?.click()}>
        Выбрать файлы
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          void addFiles(event.target.files)
          event.target.value = ''
        }}
      />
      {note && <p className="field-error">{note}</p>}
      {items.length > 0 && (
        <ul className="gallery-grid">
          {items.map((item, index) => (
            <li key={item.id} className="gallery-item">
              {urls[item.id] && <img src={urls[item.id]} alt={`Изображение ${index + 1}`} />}
              <button type="button" className="thumb-remove" aria-label={`Убрать изображение ${index + 1}`} onClick={() => remove(item.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

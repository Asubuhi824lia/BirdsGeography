import { useEffect, useState } from 'react'

export function BirdPhoto({ blob, small = false }: { blob: Blob | undefined; small?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!blob) return
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [blob])

  const className = small ? 'species-photo is-small' : 'species-photo'
  if (!url) return <span className={`${className} species-photo-empty`}>Нет фото</span>
  return <img className={className} src={url} alt="" />
}

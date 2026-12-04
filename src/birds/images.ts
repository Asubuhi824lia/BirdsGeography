const MAX_EDGE = 1600

export async function filesToBlobs(files: File[]): Promise<{ blobs: Blob[]; failed: number }> {
  const images = files.filter((file) => file.type.startsWith('image/'))
  const blobs: Blob[] = []
  let failed = 0
  for (const file of images) {
    try {
      blobs.push(await compress(file))
    } catch {
      failed += 1
    }
  }
  return { blobs, failed }
}

async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Не удалось подготовить изображение')
    context.fillStyle = '#e8e0d4'
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.86)
    })
    if (!blob) throw new Error('Не удалось прочитать изображение')
    return blob
  } finally {
    bitmap.close()
  }
}

// Photos for NCRs (migration 057): made small enough to keep on a phone and
// send over a weak signal.
//
// A phone camera gives 3–8 MB; a defect photo needs to show a weep at a bolt,
// not print on a wall. Each is redrawn at most 2048 px on its long side as a
// JPEG, typically 300–700 KB. That also turns a HEIC from an iPhone into a
// JPEG wherever the browser can read HEIC (Safari can), which the photo
// bucket accepts.

const MAX_SIDE = 2048
const QUALITY = 0.82
/** Formats the photo bucket accepts as they are. */
const ACCEPTED_AS_IS = ['image/jpeg', 'image/png', 'image/webp']

export interface PreparedPhoto {
  blob: Blob
  /** The file extension the storage path gets: jpg, png or webp. */
  ext: 'jpg' | 'png' | 'webp'
  mimeType: string
  /** When the photo was taken, as far as the device knows (file time). */
  takenAt: string
}

/**
 * Shrinks a photo for upload. Throws, with words a person can act on, when
 * the browser cannot read it and the bucket would not take it as it is.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const takenAt = new Date(file.lastModified || Date.now()).toISOString()
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
    if (!blob) throw new Error('no blob')
    return { blob, ext: 'jpg', mimeType: 'image/jpeg', takenAt }
  } catch {
    // The browser could not redraw it. A format the bucket takes goes as is;
    // anything else (a HEIC in Chrome) cannot be stored.
    if (ACCEPTED_AS_IS.includes(file.type)) {
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
      return { blob: file, ext, mimeType: file.type, takenAt }
    }
    throw new Error(
      `${file.name} could not be read here. Take it with the camera from this page, or set the phone's camera to "Most Compatible" (JPEG).`,
    )
  }
}

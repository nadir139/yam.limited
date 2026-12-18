import { supabase } from '@/lib/supabase'

// Files and photos dropped into the agent chat.
//
// Each file is uploaded to the project's own Storage folder before the message
// is sent (the member-only policy of migration 023 applies), under
// `<project>/agent-inbox/`. The agent then files it with
// action_register_document, linked to the right job, NCR or part; the server
// files anything it leaves against the project, so no upload is orphaned.
//
// Photos also get a small JPEG preview made here, which is what the model
// looks at: a 12 MP phone photo would be slow to send and costly to read, and
// the model sees no more detail than about 1568 px on the long edge.

/** What the bucket accepts (Storage → project-documents). HEIC is not on it. */
export const ACCEPTED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
]
/** For the file picker's `accept`. */
export const ACCEPT_ATTR = ACCEPTED_TYPES.join(',')
export const MAX_ATTACHMENTS = 10
/** The bucket's own limit. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024

const PREVIEW_EDGE = 1568
const PREVIEW_QUALITY = 0.82

/** An uploaded file, as the agent function receives it. */
export interface UploadedAttachment {
  path: string
  name: string
  type: string
  size: number
  /** Base64 JPEG without the data: prefix; photos only. */
  preview?: string
}

/**
 * Why a file cannot be attached, or null if it can. Checked when it is dropped,
 * so the user hears about a HEIC photo before pressing Send.
 */
export function rejectReason(file: File): string | null {
  const heic = /\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type)
  if (heic) return `${file.name}: HEIC photos are not supported. Set the camera to "Most Compatible" or export as JPEG.`
  if (!ACCEPTED_TYPES.includes(file.type)) return `${file.name}: this type of file cannot be attached.`
  if (file.size > MAX_FILE_BYTES) return `${file.name}: larger than 50 MB.`
  return null
}

/** A downscaled JPEG of a photo, base64, or undefined if the browser cannot draw it. */
async function previewOf(file: File): Promise<string | undefined> {
  if (!file.type.startsWith('image/')) return undefined
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, PREVIEW_EDGE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return undefined
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const url = canvas.toDataURL('image/jpeg', PREVIEW_QUALITY)
    return url.slice(url.indexOf(',') + 1)
  } catch {
    // The photo is still uploaded and filed; the agent just files it by name.
    return undefined
  }
}

/**
 * Uploads the files and returns what the agent function needs. If one upload
 * fails, the ones already uploaded are removed and the error is thrown, so a
 * message is sent with all of its files or none.
 */
export async function uploadAttachments(projectId: string, files: File[]): Promise<UploadedAttachment[]> {
  const done: UploadedAttachment[] = []
  try {
    for (const file of files.slice(0, MAX_ATTACHMENTS)) {
      const reason = rejectReason(file)
      if (reason) throw new Error(reason)
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const path = `${projectId}/agent-inbox/${Date.now()}_${safeName}`
      const { error } = await supabase.storage
        .from('project-documents')
        .upload(path, file, { upsert: false, contentType: file.type })
      if (error) throw new Error(`Could not upload ${file.name}: ${error.message}`)
      done.push({ path, name: file.name, type: file.type, size: file.size, preview: await previewOf(file) })
    }
    return done
  } catch (err) {
    if (done.length) {
      await supabase.storage
        .from('project-documents')
        .remove(done.map((a) => a.path))
        .catch(() => undefined)
    }
    throw err
  }
}

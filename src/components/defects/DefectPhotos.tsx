import { useEffect, useRef, useState } from 'react'
import { Camera, CloudOff, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useOutbox } from '@/hooks/useOutbox'
import { getBlob } from '@/lib/outbox'
import { useAddDefectPhotos, useDefectPhotos, usePermissions, useRemoveDefectPhoto } from '@/lib/query-hooks'
import type { DefectPhotoPayload } from '@/lib/db'

// The NCR's photos (migration 057): those on the server, and those taken on
// this device still waiting for signal, shown from the device with a mark.
// Taking one works without signal; the outbox sends it when it can.

const muted = { color: 'hsl(var(--muted-foreground))' }

/** Photos of this NCR kept in the outbox, as links to their local files. */
function useKeptPhotos(defectId: string) {
  const { items } = useOutbox()
  const kept = items.filter(
    (i) => i.kind === 'ncr_photo' && (i.payload as unknown as DefectPhotoPayload).defectId === defectId,
  )
  const ids = kept.map((i) => i.id).join(',')
  const [urls, setUrls] = useState<Array<{ id: string; url: string; failed: boolean; error?: string }>>([])
  useEffect(() => {
    let cancelled = false
    const made: string[] = []
    Promise.all(
      kept.map(async (i) => {
        const blob = await getBlob(i.id)
        if (!blob) return null
        const url = URL.createObjectURL(blob)
        made.push(url)
        return { id: i.id, url, failed: i.status === 'failed', error: i.lastError }
      }),
    ).then((list) => {
      if (!cancelled) setUrls(list.filter((x): x is NonNullable<typeof x> => x !== null))
    })
    return () => {
      cancelled = true
      made.forEach((u) => URL.revokeObjectURL(u))
    }
    // Recomputed when the set of kept items changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])
  return urls
}

export default function DefectPhotos({ defectId, ncrNumber }: { defectId: string; ncrNumber: string }) {
  const photos = useDefectPhotos(defectId)
  const kept = useKeptPhotos(defectId)
  const add = useAddDefectPhotos()
  const remove = useRemoveDefectPhoto()
  const { can } = usePermissions()
  const input = useRef<HTMLInputElement>(null)

  const onFiles = (list: FileList | null) => {
    const files = Array.from(list ?? [])
    if (input.current) input.current.value = ''
    if (files.length === 0) return
    add.mutate(
      { files, defectId, label: ncrNumber },
      {
        onSuccess: (r) => {
          if (r.sent) toast.success(`${r.sent} photo${r.sent === 1 ? '' : 's'} added to ${ncrNumber}`)
          if (r.kept) toast.success(`${r.kept} photo${r.kept === 1 ? '' : 's'} kept on this device, sent when you are back online`)
          r.failed.forEach((f) => toast.error(`Not added: ${f}`))
        },
        onError: (e) => toast.error(e.message),
      },
    )
  }

  const onRemove = (photoId: string) => {
    const reason = window.prompt('Why is this photo being removed? (It stays in the record, marked removed.)')
    if (!reason?.trim()) return
    remove.mutate({ photoId, reason: reason.trim() }, { onError: (e) => toast.error(e.message) })
  }

  const server = photos.data ?? []
  const canAdd = can('action_attach_defect_photo')
  if (!canAdd && server.length === 0 && kept.length === 0) return null

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">Photos</CardTitle>
        {canAdd && (
          <>
            {/* No `capture`: the phone offers the camera and the library. */}
            <input
              ref={input}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => onFiles(e.target.files)}
            />
            <Button size="sm" variant="outline" onClick={() => input.current?.click()} disabled={add.isPending}>
              <Camera size={14} className="mr-1.5" />
              {add.isPending ? 'Adding…' : 'Add photos'}
            </Button>
          </>
        )}
      </CardHeader>
      <CardContent>
        {photos.isError && (
          <p className="mb-2 text-xs" style={{ color: 'hsl(var(--destructive))' }}>
            Photos could not be loaded: {photos.error.message}
          </p>
        )}
        {server.length === 0 && kept.length === 0 ? (
          <p className="text-sm" style={muted}>
            {photos.isLoading ? 'Loading…' : 'No photos yet. A photo is the evidence the NCR is argued from.'}
          </p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {kept.map((k) => (
              <li key={k.id} className="relative overflow-hidden rounded-md border">
                <img src={k.url} alt="Photo waiting to be sent" className="aspect-square w-full object-cover opacity-80" />
                <span
                  className="absolute bottom-1 left-1 flex items-center gap-1 rounded bg-background/90 px-1.5 py-0.5 text-[10px]"
                  style={{ color: k.failed ? 'hsl(var(--destructive))' : 'hsl(35 80% 35%)' }}
                  title={k.error}
                >
                  <CloudOff size={10} />
                  {k.failed ? 'Refused: see outbox' : 'On this device'}
                </span>
              </li>
            ))}
            {server.map((p) => (
              <li key={p.id} className="group relative overflow-hidden rounded-md border">
                {p.url ? (
                  <a href={p.url} target="_blank" rel="noreferrer" title={p.caption ?? undefined}>
                    <img
                      src={p.url}
                      alt={p.caption ?? `Photo on ${ncrNumber}`}
                      loading="lazy"
                      className="aspect-square w-full object-cover"
                    />
                  </a>
                ) : (
                  <div className="flex aspect-square items-center justify-center text-xs" style={muted}>
                    No link
                  </div>
                )}
                <div className="truncate px-1 py-0.5 text-[10px]" style={muted}>
                  {p.added_by_name ?? 'Unknown'} ·{' '}
                  {new Date(p.taken_at ?? p.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(p.id)}
                  className="absolute right-1 top-1 rounded bg-background/90 p-0.5 opacity-70 hover:opacity-100"
                  aria-label="Remove photo"
                  title="Remove photo"
                >
                  <X size={12} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

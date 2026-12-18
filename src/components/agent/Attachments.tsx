import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { FileText, Paperclip, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'
import { ACCEPT_ATTR, MAX_ATTACHMENTS, rejectReason } from '@/lib/agent-attachments'

// Dropping, pasting and picking files for the agent chat, shared by the full
// console and the dock. The files stay in the composer until the message is
// sent; useAgentThread uploads them then. The demo takes no uploads (its
// sandboxes are purged from SQL, which cannot clear Storage), so for a demo
// user none of this shows.

export function useAttachmentDrop() {
  const enabled = useAuth().user?.isDemo !== true
  const [files, setFiles] = useState<File[]>([])
  const [notice, setNotice] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  // dragenter and dragleave fire for every child crossed; count them so the
  // overlay does not flicker while the pointer moves over the composer.
  const depth = useRef(0)

  const add = (incoming: Iterable<File>) => {
    if (!enabled) return
    const accepted: File[] = []
    const refused: string[] = []
    for (const file of incoming) {
      const reason = rejectReason(file)
      if (reason) refused.push(reason)
      else accepted.push(file)
    }
    setFiles((prev) => {
      const room = MAX_ATTACHMENTS - prev.length
      if (accepted.length > room) refused.push(`At most ${MAX_ATTACHMENTS} files per message.`)
      return [...prev, ...accepted.slice(0, Math.max(0, room))]
    })
    setNotice(refused.length ? refused.join(' ') : null)
  }

  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files')

  const dropProps = enabled
    ? {
        onDragEnter: (e: DragEvent) => {
          if (!hasFiles(e)) return
          e.preventDefault()
          depth.current += 1
          setDragging(true)
        },
        onDragOver: (e: DragEvent) => {
          if (!hasFiles(e)) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        },
        onDragLeave: (e: DragEvent) => {
          if (!hasFiles(e)) return
          depth.current = Math.max(0, depth.current - 1)
          if (depth.current === 0) setDragging(false)
        },
        onDrop: (e: DragEvent) => {
          if (!hasFiles(e)) return
          e.preventDefault()
          depth.current = 0
          setDragging(false)
          add(Array.from(e.dataTransfer.files))
        },
      }
    : {}

  /** A screenshot or photo pasted into the text box is attached; text pastes as usual. */
  const onPaste = (e: ClipboardEvent) => {
    if (!enabled) return
    const pasted = Array.from(e.clipboardData.files)
    if (!pasted.length) return
    e.preventDefault()
    add(pasted)
  }

  return {
    enabled,
    files,
    notice,
    dragging,
    dropProps,
    onPaste,
    add,
    remove: (i: number) => setFiles((prev) => prev.filter((_, j) => j !== i)),
    clear: () => {
      setFiles([])
      setNotice(null)
    },
  }
}

/** The paperclip: a hidden file input behind an icon button. */
export function AttachButton({ onFiles, disabled }: { onFiles: (files: File[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT_ATTR}
        className="hidden"
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []))
          e.target.value = '' // The same file can be picked again after removing it.
        }}
      />
      <Button
        type="button"
        size="icon"
        variant="ghost"
        disabled={disabled}
        onClick={() => input.current?.click()}
        title="Attach files or photos"
        aria-label="Attach files or photos"
      >
        <Paperclip size={15} />
      </Button>
    </>
  )
}

/** The files waiting to be sent, with a thumbnail for photos. */
export function AttachmentChips({ files, onRemove }: { files: File[]; onRemove: (i: number) => void }) {
  // One object URL per photo, revoked when the list changes or unmounts.
  const urls = useMemo(() => files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : null)), [files])
  useEffect(() => () => urls.forEach((u) => u && URL.revokeObjectURL(u)), [urls])
  if (!files.length) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {files.map((f, i) => (
        <span
          key={`${f.name}-${i}`}
          className="inline-flex max-w-[200px] items-center gap-1.5 rounded-md border bg-muted/50 py-1 pl-1 pr-1.5 text-[11px]"
        >
          {urls[i] ? (
            <img src={urls[i]!} alt="" className="h-6 w-6 rounded object-cover" />
          ) : (
            <FileText size={14} className="mx-1 flex-shrink-0 text-muted-foreground" />
          )}
          <span className="truncate">{f.name}</span>
          <button
            type="button"
            onClick={() => onRemove(i)}
            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label={`Remove ${f.name}`}
          >
            <X size={11} />
          </button>
        </span>
      ))}
    </div>
  )
}

/** Covers the chat while files are dragged over it. */
export function DropOverlay({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-lg border-2 border-dashed border-accent bg-background/85">
      <div className="flex flex-col items-center gap-2 text-sm font-medium">
        <Upload size={22} className="text-accent" />
        Drop files or photos: the agent files them where they belong
      </div>
    </div>
  )
}

/** The names of the files sent with a user turn. */
export function TurnAttachments({ names }: { names?: string[] }) {
  if (!names?.length) return null
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {names.map((n, i) => (
        <span key={i} className="inline-flex items-center gap-1 rounded border bg-background px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
          <Paperclip size={10} />
          {n}
        </span>
      ))}
    </div>
  )
}

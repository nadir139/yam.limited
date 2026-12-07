import { useState } from 'react'
import { toast } from 'sonner'
import { FilePlus2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePermissions, useUploadDocumentRevision } from '@/lib/query-hooks'
import type { Document } from '@/lib/types'

// A new revision of a document (migration 050): same number, Rev.N+1; the
// old revision stays in the library as SUPERSEDED. agent-watch then tells the
// team what the old revision was linked to, so it can be checked.

export default function ReviseDocumentButton({ doc }: { doc: Document }) {
  const { can } = usePermissions()
  const upload = useUploadDocumentRevision()
  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [note, setNote] = useState('')

  if (doc.status === 'SUPERSEDED' || !can('action_register_document_revision')) return null

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        className="h-7 px-2 text-xs"
        onClick={() => setOpen(true)}
        aria-label={`New revision of ${doc.doc_number}`}
      >
        <FilePlus2 size={12} className="mr-1" /> New rev.
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              New revision of {doc.doc_number} ({doc.revision})
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm" style={{ color: 'hsl(var(--muted-foreground))' }}>
            {doc.title}. The current revision is kept and marked superseded.
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rev-file">File</Label>
            <Input id="rev-file" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rev-note">What changed (optional)</Label>
            <Textarea id="rev-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!file || upload.isPending}
              onClick={() => {
                if (!file) return
                upload.mutate(
                  { doc, file, note: note.trim() || null },
                  {
                    onSuccess: (d) => {
                      toast.success(`${d.doc_number} ${d.revision} filed`)
                      setOpen(false)
                      setFile(null)
                      setNote('')
                    },
                    onError: (e) => toast.error(e instanceof Error ? e.message : 'Could not file the revision'),
                  },
                )
              }}
            >
              {upload.isPending ? 'Uploading…' : 'File revision'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

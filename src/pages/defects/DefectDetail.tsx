import { QueryError } from '@/components/QueryError'
import { KEPT_MESSAGE, isQueued } from '@/lib/outbox'
import { firstFailedQuery } from '@/lib/query-error'
import { DocumentOpenLink } from '@/components/DocumentOpenLink'
import { hasDocumentFile } from '@/lib/db'
import { eur, localToday, day } from '@/lib/format'
import React, { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, GitBranch } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  useDefect,
  useChangeOrders,
  useApprovals,
  useUpdateDefectStatus,
  useDocuments,
  usePermissions,
} from '@/lib/query-hooks'
import UploadDocumentForm from '@/components/actions/UploadDocumentForm'
import AmendDefectImpact from '@/components/actions/AmendDefectImpact'
import ObjectHistory from '@/components/ObjectHistory'
import MessageThread from '@/components/MessageThread'
import PartLinks from '@/components/parts/PartLinks'
import DefectPhotos from '@/components/defects/DefectPhotos'
import type { DefectSeverity } from '@/lib/types'

const SEVERITY_STYLES: Record<DefectSeverity, { bg: string; text: string }> = {
  CRITICAL: { bg: 'hsl(0 72% 51% / 0.12)', text: 'hsl(var(--destructive))' },
  HIGH: { bg: 'hsl(38 92% 50% / 0.15)', text: 'hsl(38 80% 38%)' },
  MEDIUM: { bg: 'hsl(45 93% 47% / 0.15)', text: 'hsl(45 80% 35%)' },
  LOW: { bg: 'hsl(185 60% 40% / 0.12)', text: 'hsl(var(--accent))' },
}

const STATUS_STYLES: Record<string, { bg: string; text: string }> = {
  OPEN: { bg: 'hsl(0 72% 51% / 0.1)', text: 'hsl(var(--destructive))' },
  IN_PROGRESS: { bg: 'hsl(38 92% 50% / 0.1)', text: 'hsl(38 80% 38%)' },
  PENDING_APPROVAL: { bg: 'hsl(215 50% 23% / 0.1)', text: 'hsl(var(--primary))' },
  CLOSED: { bg: 'hsl(158 64% 40% / 0.12)', text: 'hsl(var(--success))' },
  DISPUTED: { bg: 'hsl(var(--muted))', text: 'hsl(var(--muted-foreground))' },
}


function PropRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs mb-0.5" style={{ color: 'hsl(var(--muted-foreground))' }}>{label}</div>
      <div className="text-sm font-medium">{value}</div>
    </div>
  )
}

function CascadeCard({
  type,
  number,
  title,
  status,
  statusBg,
  statusText,
}: {
  type: string
  number: string
  title: string
  status: string
  statusBg: string
  statusText: string
}) {
  return (
    <div
      className="rounded-[var(--radius)] border p-3 min-w-[180px]"
      style={{
        backgroundColor: 'hsl(var(--card))',
        borderColor: 'hsl(var(--border))',
      }}
    >
      <div className="text-xs mb-1" style={{ color: 'hsl(var(--muted-foreground))' }}>{type}</div>
      <div className="font-mono text-xs font-bold mb-1">{number}</div>
      <div className="text-xs mb-2 line-clamp-2">{title}</div>
      <Badge style={{ backgroundColor: statusBg, color: statusText, border: 'none', fontSize: '10px' }}>
        {status.replace(/_/g, ' ')}
      </Badge>
    </div>
  )
}

export default function DefectDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const { data: defect, isLoading: defectLoading, error: qErr0, refetch: qRefetch0 } = useDefect(id ?? '')
  const { data: changeOrders = [], isLoading: coLoading } = useChangeOrders()
  const { data: approvals = [], isLoading: approvalsLoading } = useApprovals()
  const { data: allDocs = [] } = useDocuments()
  const updateDefect = useUpdateDefectStatus()
  const { can } = usePermissions()

  const [closeDialogOpen, setCloseDialogOpen] = useState(false)
  const [closeNotes, setCloseNotes] = useState('')
  const [closeError, setCloseError] = useState<string | null>(null)
  const [amendOpen, setAmendOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  // Only the record itself gates the page.
  //
  // This used to wait on the supplementary lists too, which meant one slow or
  // stuck list query left the whole page on "Loading..." indefinitely -- with
  // the record already fetched and sitting in the cache, unreachable. The
  // sections below all default to an empty array, so they render as "nothing
  // linked" until their data arrives and fill in when it does.
  const isLoading = defectLoading

  // A failed request shows the error and a retry, not "Loading…" or an empty page.
  const failed = firstFailedQuery([{ error: qErr0, refetch: qRefetch0 }])
  if (failed) return <QueryError error={failed.error} onRetry={failed.retry} />

  if (isLoading) {
    return <div style={{ padding: '2rem', color: 'hsl(var(--muted-foreground))' }}>Loading...</div>
  }

  if (!defect) {
    return (
      <div className="flex flex-col items-center justify-center py-20">
        <p className="text-lg font-medium">Defect not found</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/app/defects')}>
          Back to Defects
        </Button>
      </div>
    )
  }

  const ss = SEVERITY_STYLES[defect.severity]
  const st = STATUS_STYLES[defect.status]

  const linkedCO = defect.change_order_id
    ? changeOrders.find((co) => co.id === defect.change_order_id)
    : null
  const linkedApproval = linkedCO?.approval_id
    ? approvals.find((a) => a.id === linkedCO.approval_id)
    : null

  return (
    <div className="flex flex-col gap-6 max-w-4xl mx-auto">
      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-md shadow-lg text-sm font-medium text-white" style={{ backgroundColor: 'hsl(var(--success))' }}>
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-start gap-3">
        <Button variant="outline" size="sm" onClick={() => navigate('/app/defects')}>
          <ArrowLeft size={14} className="mr-1" /> Back
        </Button>
        <div className="min-w-[12rem] flex-1">
          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
            <span className="font-mono text-sm" style={{ color: 'hsl(var(--muted-foreground))' }}>
              {defect.ncr_number}
            </span>
            <Badge style={{ backgroundColor: ss.bg, color: ss.text, border: 'none' }}>
              {defect.severity}
            </Badge>
            <Badge style={{ backgroundColor: st.bg, color: st.text, border: 'none' }}>
              {defect.status.replace(/_/g, ' ')}
            </Badge>
          </div>
          <h1 className="text-xl font-bold">{defect.title}</h1>
        </div>
        {/* Status action buttons */}
        {defect.status === 'OPEN' && (
          <Button
            size="sm"
            variant="outline"
            disabled={updateDefect.isPending}
            onClick={() =>
              updateDefect.mutate(
                { id: defect.id, status: 'IN_PROGRESS', label: defect.ncr_number },
                { onSuccess: (r) => showToast(isQueued(r) ? KEPT_MESSAGE : 'NCR marked In Progress.') },
              )
            }
          >
            Mark In Progress
          </Button>
        )}
        {(defect.status === 'IN_PROGRESS' || defect.status === 'OPEN') && (
          <Button
            size="sm"
            onClick={() => setCloseDialogOpen(true)}
            style={{ backgroundColor: 'hsl(var(--success))', color: 'white' }}
          >
            Close NCR
          </Button>
        )}
        {/* Available on closed NCRs too: closing ends the status, not the
            record, and what a job really cost is usually known afterwards. */}
        {can('action_amend_defect_impact') && (
          <Button size="sm" variant="outline" onClick={() => setAmendOpen(true)}>
            Correct impact
          </Button>
        )}
      </div>

      {/* Description */}
      <Card>
        <CardContent className="p-5">
          <p className="text-sm leading-relaxed mb-3">{defect.description}</p>
          <div className="mb-4">
            <PartLinks objectType="DEFECT_RECORD" objectId={defect.id} />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <PropRow label="Location" value={defect.location_on_vessel} />
            <PropRow label="Discovered By" value={defect.discovered_by} />
            <PropRow
              label="Discovered Date"
              value={day(defect.discovered_date)}
            />
            <PropRow label="Root Cause" value={defect.root_cause.replace(/_/g, ' ')} />
            <PropRow label="Disposition" value={defect.disposition.replace(/_/g, ' ')} />
            <PropRow
              label="Class Defect"
              value={
                defect.is_class_defect ? (
                  <span style={{ color: 'hsl(var(--accent))' }}>
                    Yes {defect.class_item_ref && `(${defect.class_item_ref})`}
                  </span>
                ) : (
                  'No'
                )
              }
            />
            {defect.cost_impact != null && (
              <PropRow
                label="Cost Impact"
                value={
                  <span style={{ color: 'hsl(var(--destructive))' }}>
                    {eur(defect.cost_impact)}
                  </span>
                }
              />
            )}
            {defect.schedule_impact_days != null && (
              <PropRow
                label="Schedule Impact"
                value={
                  <span style={{ color: 'hsl(var(--warning))' }}>
                    +{defect.schedule_impact_days} days
                  </span>
                }
              />
            )}
          </div>
        </CardContent>
      </Card>

      {/* Photos: evidence, takeable without signal (migration 057) */}
      <DefectPhotos defectId={defect.id} ncrNumber={defect.ncr_number} />

      {/* Cascade section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <GitBranch size={16} />
            Cascade Chain
          </CardTitle>
        </CardHeader>
        <CardContent className="p-5 pt-0">
          {linkedCO ? (
            <div className="flex items-center gap-3 flex-wrap">
              {/* NCR */}
              <CascadeCard
                type="Defect Record"
                number={defect.ncr_number}
                title={defect.title}
                status={defect.status}
                statusBg={st.bg}
                statusText={st.text}
              />

              <div className="flex flex-col items-center gap-1">
                <ArrowRight size={18} style={{ color: 'hsl(var(--muted-foreground))' }} />
                <span className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                  triggered
                </span>
              </div>

              {/* CO */}
              <CascadeCard
                type="Change Order"
                number={linkedCO.co_number}
                title={linkedCO.title}
                status={linkedCO.status}
                statusBg="hsl(215 50% 23% / 0.1)"
                statusText="hsl(var(--primary))"
              />

              {linkedApproval && (
                <>
                  <div className="flex flex-col items-center gap-1">
                    <ArrowRight size={18} style={{ color: 'hsl(var(--muted-foreground))' }} />
                    <span className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                      requires
                    </span>
                  </div>

                  {/* Approval */}
                  <CascadeCard
                    type="Owner Approval"
                    number={linkedApproval.approval_number}
                    title={linkedApproval.title}
                    status={linkedApproval.status}
                    statusBg="hsl(38 92% 50% / 0.15)"
                    statusText="hsl(38 80% 38%)"
                  />
                </>
              )}
            </div>
          ) : (
            <div
              className="rounded-[var(--radius)] border border-dashed p-5 flex flex-col items-center gap-3 text-center"
              style={{ borderColor: 'hsl(var(--border))' }}
            >
              <div className="text-sm" style={{ color: 'hsl(var(--muted-foreground))' }}>
                No cascade triggered. Severity{' '}
                <span style={{ color: ss.text, fontWeight: 600 }}>{defect.severity}</span> — consider
                raising a Change Order.
              </div>
              <Button
                size="sm"
                style={{ backgroundColor: 'hsl(var(--accent))', color: 'white' }}
                onClick={() => navigate('/app/change-orders')}
              >
                <GitBranch size={14} className="mr-2" />
                Raise Change Order
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Attachments */}
      {(() => {
        const attachments = allDocs.filter(
          (d) => d.linked_object_type === 'DEFECT_RECORD' && d.linked_object_id === defect.id,
        )
        return (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Attachments</CardTitle>
                <UploadDocumentForm
                  linkedObjectType="DEFECT_RECORD"
                  linkedObjectId={defect.id}
                  defaultDocType="PHOTO"
                />
              </div>
            </CardHeader>
            <CardContent className="p-5 pt-0">
              {attachments.length === 0 ? (
                <p className="text-sm" style={{ color: 'hsl(var(--muted-foreground))' }}>
                  No attachments yet. Upload photos or supporting documents.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {attachments.map((doc) => (
                    <div key={doc.id} className="flex items-center gap-3 text-sm">
                      <span className="font-mono text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                        {doc.doc_number}
                      </span>
                      <span className="flex-1 truncate">{doc.title}</span>
                      <DocumentOpenLink doc={doc} />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )
      })()}

      {/* Evidence / Documents section */}
      {(() => {
        const linkedDocs = allDocs.filter(
          (d) => d.linked_object_type === 'DEFECT_RECORD' && d.linked_object_id === defect.id,
        )
        return (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Evidence & Documents</CardTitle>
                <UploadDocumentForm
                  linkedObjectType="DEFECT_RECORD"
                  linkedObjectId={defect.id}
                  defaultDocType="PHOTO"
                  label="Attach File"
                />
              </div>
            </CardHeader>
            <CardContent className="p-5 pt-0">
              {linkedDocs.length === 0 ? (
                <p className="text-sm text-center py-4" style={{ color: 'hsl(var(--muted-foreground))' }}>
                  No documents attached yet. Upload photos, reports, or evidence files.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {linkedDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center gap-3 rounded-md p-2.5"
                      style={{ backgroundColor: 'hsl(var(--muted))' }}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">{doc.title}</div>
                        <div className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                          {doc.doc_number} · {doc.doc_type.replace(/_/g, ' ')} ·{' '}
                          {doc.file_size ? `${Math.round(doc.file_size / 1024)} KB` : hasDocumentFile(doc) ? 'Link' : 'No file'}
                        </div>
                      </div>
                      <DocumentOpenLink doc={doc} className="text-xs font-medium hover:underline shrink-0" />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )
      })()}

      {/* Conversation */}
      <Card>
        <CardContent className="p-5">
          <MessageThread objectType="DEFECT_RECORD" objectId={defect.id} />
        </CardContent>
      </Card>

      {/* History */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">History</CardTitle>
        </CardHeader>
        <CardContent>
          <ObjectHistory objectType="DEFECT_RECORD" objectId={defect.id} />
        </CardContent>
      </Card>

      {/* Close NCR dialog */}
      <Dialog open={closeDialogOpen} onOpenChange={setCloseDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close NCR — {defect.ncr_number}</DialogTitle>
          </DialogHeader>
          <p className="text-sm mb-4" style={{ color: 'hsl(var(--muted-foreground))' }}>
            Say what actually happened. This is kept on the NCR's record and its
            thread — it is what anyone reading the job back later has to go on,
            including the agent.
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="close-notes">Closure notes (required)</Label>
            <Textarea
              id="close-notes"
              value={closeNotes}
              onChange={(e) => {
                setCloseNotes(e.target.value)
                setCloseError(null)
              }}
              placeholder="What was the real cause, and what was done about it?"
              rows={3}
            />
            {closeError && (
              <p className="text-xs" style={{ color: 'hsl(var(--destructive))' }}>
                {closeError}
              </p>
            )}
          </div>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setCloseDialogOpen(false)}>Cancel</Button>
            <Button
              disabled={updateDefect.isPending || closeNotes.trim().length === 0}
              onClick={() =>
                updateDefect.mutate(
                  {
                    id: defect.id,
                    status: 'CLOSED',
                    closedDate: localToday(),
                    notes: closeNotes,
                    label: defect.ncr_number,
                  },
                  {
                    onSuccess: (r) => {
                      setCloseDialogOpen(false)
                      setCloseNotes('')
                      showToast(isQueued(r) ? KEPT_MESSAGE : 'NCR closed. Your note is on the record.')
                    },
                    onError: (e) => setCloseError(e.message),
                  },
                )
              }
              style={{ backgroundColor: 'hsl(var(--success))', color: 'white' }}
            >
              {updateDefect.isPending ? 'Closing…' : 'Confirm Close'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Correct the recorded impact */}
      <Dialog open={amendOpen} onOpenChange={setAmendOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Correct impact — {defect.ncr_number}</DialogTitle>
          </DialogHeader>
          <AmendDefectImpact
            defect={defect}
            onSaved={() => {
              setAmendOpen(false)
              showToast('Record corrected. The old figures are kept in its history.')
            }}
            onCancel={() => setAmendOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}

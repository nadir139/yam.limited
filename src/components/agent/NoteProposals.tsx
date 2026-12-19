import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Check, Loader2, Wrench, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePermissions, useWorkPackages } from '@/lib/query-hooks'
import {
  applyAgentProposal,
  decisionsKey,
  dismissAgentProposal,
  useAgentFixDecisions,
  type Decision,
  type NoteProposal,
} from './notes'

// The fixes the agent brings with a note (agent-watch, migration 050). Each
// was simulated with the schedule engine before it was written; nothing is
// applied until a person presses Apply, and the Action still checks that
// person's permission. Only the Actions listed here can be run from a note,
// whatever a note says (the database keeps the same list).
//
// Apply and Dismiss go through action_apply_agent_proposal and
// action_dismiss_agent_proposal (migration 055): the database reads the fix
// from the note, runs it and records the decision -- proposal, outcome, who,
// when, why -- in the decision record. That record is what the twin learns from.

const muted = { color: 'hsl(var(--muted-foreground))' }

type ActionProposal = Extract<NoteProposal, { kind: 'action' }>

function DecidedLabel({ d }: { d: Decision }) {
  const accepted = d.outcome === 'ACCEPTED'
  return (
    <span
      className="flex shrink-0 items-center gap-1 text-[11px]"
      style={{ color: accepted ? 'hsl(var(--success))' : 'hsl(var(--muted-foreground))' }}
      title={d.reason ?? undefined}
    >
      {accepted ? <Check size={12} /> : <X size={12} />}
      {accepted ? 'Applied' : 'Dismissed'} · {d.decided_by_name}
    </span>
  )
}

function RescheduleProposal({
  p,
  noteId,
  index,
  projectId,
  decision,
}: {
  p: ActionProposal
  noteId: string
  index: number
  projectId: string
  decision: Decision | undefined
}) {
  const qc = useQueryClient()
  const { can } = usePermissions()
  const { data: wps } = useWorkPackages()
  const [error, setError] = useState<string | null>(null)
  const [dismissing, setDismissing] = useState(false)
  const [reason, setReason] = useState('')

  const id = String(p.params.p_work_package_id ?? '')
  const start = String(p.params.p_planned_start ?? '')
  const end = String(p.params.p_planned_end ?? '')
  const wp = wps?.find((w) => w.id === id)
  // Before migration 055 a fix applied left no decision: the record holding
  // these dates is the only sign, so it still counts as applied.
  const appliedBefore = !decision && Boolean(wp && wp.planned_start === start && wp.planned_end === end)
  const mayDecide = can('action_reschedule_work_package')

  const settled = () => {
    qc.invalidateQueries({ queryKey: decisionsKey(projectId) })
    qc.invalidateQueries({ queryKey: ['work-packages'] })
    qc.invalidateQueries({ queryKey: ['work-package'] })
    qc.invalidateQueries({ queryKey: ['events'] })
  }
  const onError = (e: unknown) => setError(e instanceof Error ? e.message : 'Could not record it')
  const apply = useMutation({ mutationFn: () => applyAgentProposal(noteId, index), onSuccess: settled, onError })
  const dismiss = useMutation({
    mutationFn: () => dismissAgentProposal(noteId, index, reason.trim() || null),
    onSuccess: () => {
      setDismissing(false)
      settled()
    },
    onError,
  })
  const busy = apply.isPending || dismiss.isPending

  if (!id || !start || !end) return null
  return (
    <div className="mt-2 rounded-md border bg-background p-2.5" data-testid="note-proposal">
      <div className="flex items-start gap-2">
        <Wrench size={13} className="mt-0.5 shrink-0" style={muted} />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-medium leading-snug">{p.label}</p>
          <p className="text-[11px] leading-snug" style={muted}>
            {p.effect}
          </p>
          {error && (
            <p className="mt-1 text-[11px]" style={{ color: 'hsl(var(--destructive))' }}>
              {error}
            </p>
          )}
        </div>
        {decision ? (
          <DecidedLabel d={decision} />
        ) : appliedBefore ? (
          <span className="flex shrink-0 items-center gap-1 text-[11px]" style={{ color: 'hsl(var(--success))' }}>
            <Check size={12} /> Applied
          </span>
        ) : mayDecide && !dismissing ? (
          <div className="flex shrink-0 gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-[11px]"
              disabled={busy}
              onClick={() => {
                setError(null)
                setDismissing(true)
              }}
            >
              Dismiss
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-[11px]"
              disabled={busy || !wp}
              onClick={() => {
                setError(null)
                apply.mutate()
              }}
            >
              {apply.isPending ? <Loader2 size={12} className="animate-spin" /> : 'Apply'}
            </Button>
          </div>
        ) : null}
      </div>
      {dismissing && !decision && (
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            setError(null)
            dismiss.mutate()
          }}
        >
          <Input
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why not? (optional, helps the agent learn)"
            className="h-7 text-[11px]"
            maxLength={500}
          />
          <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-[11px]" onClick={() => setDismissing(false)} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" size="sm" variant="outline" className="h-7 px-2.5 text-[11px]" disabled={busy}>
            {dismiss.isPending ? <Loader2 size={12} className="animate-spin" /> : 'Dismiss'}
          </Button>
        </form>
      )}
    </div>
  )
}

export default function NoteProposals({
  noteId,
  projectId,
  proposals,
  onNavigate,
}: {
  noteId: string
  projectId: string
  proposals?: NoteProposal[]
  onNavigate?: () => void
}) {
  const hasFix = Boolean(proposals?.some((p) => p.kind === 'action'))
  const { data: decisions } = useAgentFixDecisions(hasFix ? projectId : '')
  if (!proposals?.length) return null
  return (
    <div>
      {proposals.map((p, i) => {
        if (p.kind === 'action' && p.action === 'action_reschedule_work_package') {
          const decision = decisions?.find((d) => d.agent_note_id === noteId && d.proposal_index === i)
          return <RescheduleProposal key={i} p={p} noteId={noteId} index={i} projectId={projectId} decision={decision} />
        }
        // Only links inside the app: a note never sends anyone off-site.
        if (p.kind === 'link' && p.href.startsWith('/app/')) {
          return (
            <Link
              key={i}
              to={p.href}
              onClick={onNavigate}
              className="mt-2 mr-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] hover:bg-accent/5"
            >
              {p.label} <ArrowRight size={11} />
            </Link>
          )
        }
        return null
      })}
    </div>
  )
}

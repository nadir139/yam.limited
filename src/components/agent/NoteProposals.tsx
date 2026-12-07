import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Loader2, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { usePermissions, useRescheduleWorkPackage, useWorkPackages } from '@/lib/query-hooks'
import type { NoteProposal } from './notes'

// The fixes the agent brings with a note (agent-watch, migration 050). Each
// was simulated with the schedule engine before it was written; nothing is
// applied until a person presses Apply, and the Action still checks that
// person's permission. Only the Actions listed here can be run from a note,
// whatever a note says.

const muted = { color: 'hsl(var(--muted-foreground))' }

function RescheduleProposal({ p }: { p: Extract<NoteProposal, { kind: 'action' }> }) {
  const { can } = usePermissions()
  const { data: wps } = useWorkPackages()
  const reschedule = useRescheduleWorkPackage()
  const [error, setError] = useState<string | null>(null)

  const id = String(p.params.p_work_package_id ?? '')
  const start = String(p.params.p_planned_start ?? '')
  const end = String(p.params.p_planned_end ?? '')
  const wp = wps?.find((w) => w.id === id)
  // Already applied (here or by someone else): the record holds these dates.
  const applied = Boolean(wp && wp.planned_start === start && wp.planned_end === end)
  const mayApply = can('action_reschedule_work_package')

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
        {applied ? (
          <span className="flex items-center gap-1 text-[11px]" style={{ color: 'hsl(var(--success))' }}>
            <Check size={12} /> Applied
          </span>
        ) : mayApply ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2.5 text-[11px]"
            disabled={reschedule.isPending || !wp}
            onClick={() => {
              setError(null)
              reschedule.mutate(
                { id, start, end, reason: typeof p.params.p_reason === 'string' ? p.params.p_reason : 'Applied from an agent note' },
                { onError: (e) => setError(e instanceof Error ? e.message : 'Could not apply it') },
              )
            }}
          >
            {reschedule.isPending ? <Loader2 size={12} className="animate-spin" /> : 'Apply'}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export default function NoteProposals({ proposals, onNavigate }: { proposals?: NoteProposal[]; onNavigate?: () => void }) {
  if (!proposals?.length) return null
  return (
    <div>
      {proposals.map((p, i) => {
        if (p.kind === 'action' && p.action === 'action_reschedule_work_package') {
          return <RescheduleProposal key={i} p={p} />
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

import { Link } from 'react-router-dom'
import { CalendarClock, Coins, GitBranch, Wallet } from 'lucide-react'
import { day, eur } from '@/lib/format'
import { fromDay, type DecisionImpact } from '@/lib/schedule'

// "Simulate before you approve": the project either way, before the owner
// decides. Numbers come from simulateDecision (the schedule engine the Gantt
// and the agent use), so this panel cannot disagree with the chart.

const muted = { color: 'hsl(var(--muted-foreground))' }
const bad = { color: 'hsl(var(--destructive))' }
const good = { color: 'hsl(var(--success))' }

const d = (n: number | null) => (n === null ? '—' : day(fromDay(n)))
const plus = (n: number) => (n > 0 ? `+${n}` : String(n))

/** One line for the approval card: the finish and the money, either way. */
export function DecisionImpactSummary({ impact }: { impact: DecisionImpact | null }) {
  if (!impact) return null
  const parts: Array<{ text: string; tone?: 'bad' | 'good' }> = []

  if (!impact.placed) {
    if (impact.scheduleDeltaDays) parts.push({ text: `${impact.scheduleDeltaDays} days not placed on the plan` })
  } else if (impact.finishDeltaDays === 0) {
    parts.push({ text: 'Finish unchanged: float absorbs it', tone: 'good' })
  } else if (impact.finishDeltaDays !== null) {
    parts.push({ text: `Finish ${d(impact.finishIfApproved)} (${plus(impact.finishDeltaDays)} d)`, tone: 'bad' })
  }
  if (impact.lateIfApproved && !impact.lateIfRejected) {
    parts.push({ text: `${impact.lateIfApproved} d past delivery`, tone: 'bad' })
  }
  const missed = impact.stages.filter((s) => s.missesDueDate).length
  if (missed) parts.push({ text: missed > 1 ? `${missed} payment stages miss their dates` : '1 payment stage misses its date', tone: 'bad' })
  const left = impact.budget.contingencyLeftIfApproved
  if (left !== null) parts.push({ text: `Contingency left ${eur(left)}`, tone: left < 0 ? 'bad' : undefined })

  if (!parts.length) return null
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mb-3" data-testid="decision-impact-summary">
      <span className="font-medium" style={muted}>If approved:</span>
      {parts.map((p) => (
        <span key={p.text} style={p.tone === 'bad' ? bad : p.tone === 'good' ? good : undefined}>
          {p.text}
        </span>
      ))}
    </div>
  )
}

/** The whole picture, in the decision dialog. */
export function DecisionImpactDetail({ impact }: { impact: DecisionImpact | null }) {
  if (!impact) {
    return (
      <p className="text-xs mb-4" style={muted}>
        No change order is linked to this approval, so there is nothing to simulate.
      </p>
    )
  }
  const { budget } = impact

  return (
    <div
      className="rounded-[var(--radius)] border p-3 mb-4 flex flex-col gap-3 text-sm"
      style={{ borderColor: 'hsl(var(--border))', backgroundColor: 'hsl(var(--muted) / 0.4)' }}
      data-testid="decision-impact-detail"
    >
      <div className="text-xs font-semibold uppercase tracking-wide" style={muted}>
        What this decision does
      </div>

      {/* Schedule */}
      <div className="flex gap-2">
        <CalendarClock size={16} className="shrink-0 mt-0.5" style={muted} />
        <div>
          {!impact.placed ? (
            <span>
              {impact.scheduleDeltaDays
                ? `Its ${impact.scheduleDeltaDays} days are not tied to a work package (no NCR links it to one), so the plan cannot place them.`
                : 'It adds no time to the plan.'}
            </span>
          ) : (
            <>
              <div className="grid grid-cols-[auto_1fr] gap-x-3">
                <span style={muted}>Rejected</span>
                <span>
                  finish {d(impact.finishIfRejected)}
                  {impact.lateIfRejected ? <span style={bad}> · {impact.lateIfRejected} d late</span> : null}
                </span>
                <span style={muted}>Approved</span>
                <span>
                  finish {d(impact.finishIfApproved)}
                  {impact.finishDeltaDays ? (
                    <span style={bad}> ({plus(impact.finishDeltaDays)} d)</span>
                  ) : (
                    <span style={good}> (float absorbs it)</span>
                  )}
                  {impact.lateIfApproved ? <span style={bad}> · {impact.lateIfApproved} d late</span> : null}
                </span>
              </div>
              {impact.plannedDelivery !== null && (
                <div className="text-xs mt-1" style={muted}>
                  Planned delivery {d(impact.plannedDelivery)}
                  {impact.onCriticalPath ? ' · the work is on the critical path' : ''}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Packages that move */}
      {impact.moved.length > 0 && (
        <div className="flex gap-2">
          <GitBranch size={16} className="shrink-0 mt-0.5" style={muted} />
          <ul className="flex flex-col gap-0.5">
            {impact.moved.slice(0, 6).map((m) => (
              <li key={m.id}>
                <Link to={`/app/work-packages/${m.id}`} className="font-mono text-xs underline-offset-2 hover:underline">
                  {m.wpNumber}
                </Link>{' '}
                <span className="text-xs">
                  ends {d(m.endIfApproved)} <span style={muted}>instead of {d(m.endIfRejected)}</span>{' '}
                  <span style={m.critical ? bad : muted}>({plus(m.days)} d{m.critical ? ', critical' : ''})</span>
                </span>
              </li>
            ))}
            {impact.moved.length > 6 && (
              <li className="text-xs" style={muted}>
                and {impact.moved.length - 6} more
              </li>
            )}
          </ul>
        </div>
      )}

      {/* Payment stages */}
      {impact.stages.length > 0 && (
        <div className="flex gap-2">
          <Wallet size={16} className="shrink-0 mt-0.5" style={muted} />
          <ul className="flex flex-col gap-0.5 text-xs">
            {impact.stages.map((s) => (
              <li key={s.id} style={s.missesDueDate ? bad : undefined}>
                “{s.title}” ({s.amount.toLocaleString('en-GB')} {s.currency}) can be released from {d(s.readyIfApproved)}
                {s.dueDate !== null ? `; due ${d(s.dueDate)}` : ''}
                {s.missesDueDate ? ' — approving makes it late' : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Money */}
      <div className="flex gap-2">
        <Coins size={16} className="shrink-0 mt-0.5" style={muted} />
        <div className="text-xs">
          <div>
            This change order: <strong>{eur(impact.costDelta)}</strong>
            {budget.locked !== null ? <span style={muted}> · budget {eur(budget.locked)}</span> : null}
          </div>
          {budget.contingency !== null && budget.contingencyLeftIfApproved !== null ? (
            <div style={budget.contingencyLeftIfApproved < 0 ? bad : muted}>
              Contingency {eur(budget.contingency)} − approved so far {eur(budget.approvedSoFar)} − this ={' '}
              {eur(budget.contingencyLeftIfApproved)}
              {budget.contingencyLeftIfApproved < 0 ? ' (over)' : ''}
            </div>
          ) : (
            <div style={muted}>No contingency is recorded on the project.</div>
          )}
        </div>
      </div>
    </div>
  )
}

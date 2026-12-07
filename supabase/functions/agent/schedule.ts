// The schedule engine: from the recorded plan to what will actually happen.
//
// One implementation, used twice. The app imports it (src/lib/schedule.ts
// re-exports this file) to draw the Gantt; the agent imports it to answer
// "what slips if…". Two copies would disagree within a month, and a user who
// sees one forecast on the chart and another from the agent stops trusting
// both. So this file has no imports and no runtime-specific APIs: it must
// compile unchanged in Vite and in Deno.
//
// What is stored: planned, actual and baseline dates; dependencies; change
// orders with a schedule delta. What is derived here: the forecast, slip,
// float and the critical path. Deriving it means it can never be stale.

export interface ScheduleWorkPackage {
  id: string
  wp_number: string
  title: string
  discipline: string
  status: string
  planned_start: string | null
  planned_end: string | null
  actual_start: string | null
  actual_end: string | null
  baseline_start: string | null
  baseline_end: string | null
}

export interface ScheduleDependency {
  predecessor_id: string
  successor_id: string
  kind: string // 'FS' | 'SS'
  lag_days: number
}

/** A change order's schedule delta, attributed to the work package it hits. */
export interface ScheduleDelay {
  work_package_id: string
  days: number
  source: string // e.g. CO-2026-003
  pending: boolean // still awaiting owner approval
}

export interface ScheduleItem {
  id: string
  wpNumber: string
  title: string
  discipline: string
  status: string
  scheduled: boolean
  complete: boolean
  started: boolean
  /** As planned (day numbers). Null when unscheduled. */
  plannedStart: number | null
  plannedEnd: number | null
  baselineStart: number | null
  baselineEnd: number | null
  actualStart: number | null
  actualEnd: number | null
  /** What will happen, given progress, dependencies and change orders. */
  forecastStart: number | null
  forecastEnd: number | null
  /** Forecast end minus baseline end (or planned end with no baseline). */
  slipDays: number | null
  /** Days this item can slip before the project finish moves. */
  floatDays: number | null
  critical: boolean
  /** Days added by change orders, and which ones. */
  delayDays: number
  delaySources: string[]
  /** A change order affecting it still waits on an owner decision. */
  awaitingApproval: boolean
  /** Why the forecast start is later than planned, if it is. */
  drivenBy: string | null
  /** Not started, and the planned start has passed. */
  lateStart: boolean
  /** Started but past its forecast end and not complete. */
  overdue: boolean
}

export interface ScheduleResult {
  items: ScheduleItem[]
  byId: Record<string, ScheduleItem>
  /** Earliest planned/forecast day across the plan. */
  start: number | null
  /** Latest forecast end across the plan. */
  forecastFinish: number | null
  plannedFinish: number | null
  baselineFinish: number | null
  /**
   * What the finish was committed to: each package's baseline end where it has
   * one, its planned end where it does not. Slip is measured against this.
   * Using the baseline alone would compare the whole project with only the
   * packages that happened to be baselined.
   */
  committedFinish: number | null
  criticalPath: string[]
  unscheduled: string[]
  today: number
}

const DAY_MS = 86_400_000

/** 'YYYY-MM-DD' (or an ISO timestamp) to a whole day number, timezone-free. */
export function toDay(iso: string | null | undefined): number | null {
  if (!iso) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return null
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS)
}

/** A day number back to 'YYYY-MM-DD'. */
export function fromDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

export function computeSchedule(input: {
  workPackages: ScheduleWorkPackage[]
  dependencies: ScheduleDependency[]
  delays?: ScheduleDelay[]
  /** Today as 'YYYY-MM-DD' in the viewer's timezone. */
  today: string
}): ScheduleResult {
  const today = toDay(input.today) ?? Math.floor(Date.now() / DAY_MS)
  const items: ScheduleItem[] = []
  const byId: Record<string, ScheduleItem> = {}

  const delaysFor = new Map<string, ScheduleDelay[]>()
  for (const d of input.delays ?? []) {
    if (!d.days) continue
    const list = delaysFor.get(d.work_package_id) ?? []
    list.push(d)
    delaysFor.set(d.work_package_id, list)
  }

  for (const wp of input.workPackages) {
    let ps = toDay(wp.planned_start)
    let pe = toDay(wp.planned_end)
    // One date is a one-day package, as the reschedule Action treats it.
    ps = ps ?? pe
    pe = pe ?? ps
    if (ps !== null && pe !== null && pe < ps) pe = ps

    const delays = delaysFor.get(wp.id) ?? []
    const complete = wp.status === 'COMPLETE'
    const item: ScheduleItem = {
      id: wp.id,
      wpNumber: wp.wp_number,
      title: wp.title,
      discipline: wp.discipline,
      status: wp.status,
      scheduled: ps !== null,
      complete,
      started: Boolean(wp.actual_start) || complete || wp.status === 'ACTIVE' || wp.status === 'EXPANDED',
      plannedStart: ps,
      plannedEnd: pe,
      baselineStart: toDay(wp.baseline_start),
      baselineEnd: toDay(wp.baseline_end),
      actualStart: toDay(wp.actual_start),
      actualEnd: toDay(wp.actual_end),
      forecastStart: null,
      forecastEnd: null,
      slipDays: null,
      floatDays: null,
      critical: false,
      delayDays: delays.reduce((sum, d) => sum + d.days, 0),
      delaySources: delays.map((d) => d.source),
      awaitingApproval: delays.some((d) => d.pending),
      drivenBy: null,
      lateStart: false,
      overdue: false,
    }
    items.push(item)
    byId[item.id] = item
  }

  const deps = input.dependencies.filter((d) => byId[d.predecessor_id] && byId[d.successor_id])
  const preds = new Map<string, ScheduleDependency[]>()
  const succs = new Map<string, ScheduleDependency[]>()
  for (const d of deps) {
    preds.set(d.successor_id, [...(preds.get(d.successor_id) ?? []), d])
    succs.set(d.predecessor_id, [...(succs.get(d.predecessor_id) ?? []), d])
  }

  // Topological order (Kahn). The database refuses cycles; anything left over
  // after the sort is appended so a bad row degrades the forecast, not the page.
  const indegree = new Map(items.map((i) => [i.id, 0]))
  for (const d of deps) indegree.set(d.successor_id, (indegree.get(d.successor_id) ?? 0) + 1)
  const queue = items.filter((i) => indegree.get(i.id) === 0).map((i) => i.id)
  const order: string[] = []
  while (queue.length) {
    const id = queue.shift()!
    order.push(id)
    for (const d of succs.get(id) ?? []) {
      const n = (indegree.get(d.successor_id) ?? 0) - 1
      indegree.set(d.successor_id, n)
      if (n === 0) queue.push(d.successor_id)
    }
  }
  for (const i of items) if (!order.includes(i.id)) order.push(i.id)

  // Forward pass: earliest the work can really happen.
  for (const id of order) {
    const it = byId[id]
    if (!it.scheduled) continue
    const duration = it.plannedEnd! - it.plannedStart!

    if (it.complete && it.actualEnd !== null) {
      it.forecastStart = it.actualStart ?? it.plannedStart
      it.forecastEnd = it.actualEnd
      continue
    }

    let start = it.actualStart ?? it.plannedStart!
    if (!it.started) {
      // Waiting on predecessors.
      for (const d of preds.get(id) ?? []) {
        const p = byId[d.predecessor_id]
        if (p.forecastStart === null || p.forecastEnd === null) continue
        const earliest =
          d.kind === 'SS' ? p.forecastStart + d.lag_days : p.forecastEnd + 1 + d.lag_days
        if (earliest > start) {
          start = earliest
          it.drivenBy = p.wpNumber
        }
      }
      // A start date in the past that has not happened has not happened.
      if (start < today) {
        it.lateStart = true
        start = today
        it.drivenBy = it.drivenBy ?? 'not started'
      }
    }

    // Work under way finishes when its plan says it finishes: the planned
    // end is the commitment, and a start that slipped does not quietly move
    // it. (Counting the planned duration from the actual start instead meant
    // dragging the end of a started bar on the chart changed nothing you
    // could see.) Work not yet started keeps its duration from wherever it
    // can really begin.
    let end = it.started
      ? Math.max(start, it.plannedEnd!) + it.delayDays
      : start + duration + it.delayDays
    if (it.started && !it.complete && end < today) {
      it.overdue = true
      end = today
    }
    it.forecastStart = start
    it.forecastEnd = end
  }

  // Project finish, then a backward pass for float and the critical path.
  const scheduled = items.filter((i) => i.forecastEnd !== null)
  const forecastFinish = scheduled.length ? Math.max(...scheduled.map((i) => i.forecastEnd!)) : null

  const lateFinish = new Map<string, number>()
  for (const id of [...order].reverse()) {
    const it = byId[id]
    if (it.forecastEnd === null || it.forecastStart === null || forecastFinish === null) continue
    const duration = it.forecastEnd - it.forecastStart
    let lf = forecastFinish
    for (const d of succs.get(id) ?? []) {
      const s = byId[d.successor_id]
      const sLf = lateFinish.get(s.id)
      if (sLf === undefined || s.forecastEnd === null || s.forecastStart === null) continue
      const sLs = sLf - (s.forecastEnd - s.forecastStart)
      const limit = d.kind === 'SS' ? sLs - d.lag_days + duration : sLs - 1 - d.lag_days
      lf = Math.min(lf, limit)
    }
    lateFinish.set(id, lf)
    it.floatDays = it.complete ? null : lf - it.forecastEnd
    it.critical = !it.complete && it.floatDays !== null && it.floatDays <= 0
  }

  for (const it of items) {
    const reference = it.baselineEnd ?? it.plannedEnd
    if (it.forecastEnd !== null && reference !== null) it.slipDays = it.forecastEnd - reference
  }

  const plannedEnds = items.map((i) => i.plannedEnd).filter((d): d is number => d !== null)
  const committedEnds = items
    .map((i) => i.baselineEnd ?? i.plannedEnd)
    .filter((d): d is number => d !== null)
  const baselineEnds = items.map((i) => i.baselineEnd).filter((d): d is number => d !== null)
  const starts = items
    .flatMap((i) => [i.plannedStart, i.forecastStart, i.baselineStart])
    .filter((d): d is number => d !== null)

  return {
    items,
    byId,
    start: starts.length ? Math.min(...starts) : null,
    forecastFinish,
    plannedFinish: plannedEnds.length ? Math.max(...plannedEnds) : null,
    baselineFinish: baselineEnds.length ? Math.max(...baselineEnds) : null,
    committedFinish: committedEnds.length ? Math.max(...committedEnds) : null,
    criticalPath: order.filter((id) => byId[id].critical),
    unscheduled: items.filter((i) => !i.scheduled).map((i) => i.id),
    today,
  }
}

/**
 * Change orders' schedule deltas, attributed to the work package they hit.
 *
 * A change order reaches a package through the NCR that raised it. Rejected
 * ones add nothing; one still awaiting the owner counts, flagged as pending,
 * because the plan should show the risk before the decision rather than after.
 */
export function delaysFromChangeOrders(
  changeOrders: Array<{
    co_number: string
    status: string
    schedule_delta_days: number | null
    defect_record_id: string | null
  }>,
  defects: Array<{ id: string; work_package_id: string | null }>,
): ScheduleDelay[] {
  const wpForDefect = new Map(defects.map((d) => [d.id, d.work_package_id]))
  const out: ScheduleDelay[] = []
  for (const co of changeOrders) {
    if (co.status === 'REJECTED' || !co.schedule_delta_days || !co.defect_record_id) continue
    const wp = wpForDefect.get(co.defect_record_id)
    if (!wp) continue
    out.push({
      work_package_id: wp,
      days: co.schedule_delta_days,
      source: co.co_number,
      pending: co.status === 'PENDING_APPROVAL' || co.status === 'DRAFT',
    })
  }
  return out
}

// ─── From a drop on the chart to a plan ─────────────────────────────────────

export type DragMode = 'move' | 'start' | 'end'

export interface DropPlan {
  /** Planned dates to store, as day numbers. */
  start: number
  end: number
  /** Why the plan is not exactly what was dropped, when it is not. */
  adjusted: string | null
}

/**
 * The planned dates that put a bar where it was let go of.
 *
 * The chart draws the forecast; the record stores the plan. They differ for
 * work under way (it runs from its actual start), for work that is late to
 * start (it cannot begin before today), for work held by a predecessor and
 * for work carrying change-order days (drawn on the end of the bar). Adding
 * the drag distance to the plan, as the chart used to, therefore moved the
 * record somewhere other than where the bar was dropped. This works back from
 * the dropped bar instead.
 *
 * `delta` is in days. Returns null when the item cannot be moved that way
 * (complete, unscheduled, or the start of work already under way).
 */
export function planForDrop(it: ScheduleItem, mode: DragMode, delta: number, today: number): DropPlan | null {
  if (it.complete || it.forecastStart === null || it.forecastEnd === null || it.plannedStart === null || it.plannedEnd === null) {
    return null
  }
  const delay = it.delayDays

  if (it.started) {
    // Under way: the start is a fact. Only the finish moves, whichever part
    // of the bar was dragged.
    if (mode === 'start') return null
    const end = Math.max(it.forecastStart, it.forecastEnd + delta - delay)
    return {
      // The plan's start is brought in line with the fact, so a stale planned
      // start (WP-MECH-001 kept "15 Nov" after starting on 6 Oct) cannot
      // linger and contradict the chart.
      start: it.actualStart ?? it.forecastStart,
      end,
      adjusted: mode === 'move' ? 'Work under way keeps its start; its finish moved' : null,
    }
  }

  let s = it.forecastStart
  let e = it.forecastEnd
  if (mode === 'move') {
    s += delta
    e += delta
  } else if (mode === 'start') {
    s = Math.min(e - delay, s + delta)
  } else {
    e = Math.max(s + delay, e + delta)
  }

  // Work not started cannot be planned to start in the past.
  let adjusted: string | null = null
  if (s < today) {
    adjusted = 'It has not started, so it cannot begin before today'
    if (mode === 'move') e += today - s
    s = today
  }
  return { start: s, end: Math.max(s, e - delay), adjusted }
}

// ─── What a decision does, before it is taken ──────────────────────────────
//
// "Simulate before you approve." An owner deciding a change order sees the
// project as it would be either way: the finish, the packages that move, the
// payment stages whose conditions can no longer be met by their due date, and
// what is left of the contingency. Both scenarios run through computeSchedule
// above, so the numbers are the chart's numbers.
//
// Every other change order stays as the plan already counts it (a pending one
// counts, flagged), so the difference between the two scenarios is this
// decision and nothing else.

export interface DecisionChangeOrder {
  id: string
  co_number: string
  title?: string | null
  status: string
  cost_delta: number | null
  schedule_delta_days: number | null
  defect_record_id: string | null
}

/** A payment stage, reduced to what the simulation reads. */
export interface DecisionStage {
  id: string
  title: string
  amount: number
  currency?: string
  due_date: string | null
  status: string
  /** As stored on the stage (migration 042); only WORK_PACKAGE_COMPLETE is placed in time. */
  conditions: Array<{ type: string; id?: string }>
}

export interface DecisionMove {
  id: string
  wpNumber: string
  title: string
  endIfRejected: number | null
  endIfApproved: number | null
  days: number
  critical: boolean
}

export interface DecisionStageImpact {
  id: string
  title: string
  amount: number
  currency: string
  dueDate: number | null
  /** The day its last work-package condition can be met, in each scenario. */
  readyIfRejected: number | null
  readyIfApproved: number | null
  /** Approving makes its conditions impossible to meet by its due date. */
  missesDueDate: boolean
}

export interface DecisionImpact {
  changeOrderId: string
  coNumber: string
  costDelta: number
  scheduleDeltaDays: number
  /** Where the days land: the work package of the NCR that raised it. */
  workPackageId: string | null
  /** False when the days cannot be placed on the plan (no NCR or no package). */
  placed: boolean
  finishIfApproved: number | null
  finishIfRejected: number | null
  /** How far approving moves the project finish. 0 when float absorbs it. */
  finishDeltaDays: number | null
  plannedDelivery: number | null
  /** Days past planned delivery (0 when on time, null with no delivery date). */
  lateIfApproved: number | null
  lateIfRejected: number | null
  onCriticalPath: boolean
  moved: DecisionMove[]
  stages: DecisionStageImpact[]
  budget: {
    locked: number | null
    contingency: number | null
    /** Change orders already approved or implemented. */
    approvedSoFar: number
    /** Contingency left if every approved change order, and this one, is paid from it. */
    contingencyLeftIfApproved: number | null
  }
}

const APPROVED_CO = new Set(['APPROVED', 'IMPLEMENTED'])

export function simulateDecision(input: {
  workPackages: ScheduleWorkPackage[]
  dependencies: ScheduleDependency[]
  changeOrders: DecisionChangeOrder[]
  defects: Array<{ id: string; work_package_id: string | null }>
  today: string
  changeOrderId: string
  plannedDelivery?: string | null
  budget?: { locked: number | null; contingency: number | null }
  stages?: DecisionStage[]
}): DecisionImpact | null {
  const co = input.changeOrders.find((c) => c.id === input.changeOrderId)
  if (!co) return null

  const others = input.changeOrders.filter((c) => c.id !== co.id)
  const base = delaysFromChangeOrders(others, input.defects)
  // Approving: this change order's days count as decided.
  const mine = delaysFromChangeOrders([{ ...co, status: 'APPROVED' }], input.defects)
  const run = (delays: ScheduleDelay[]) =>
    computeSchedule({ workPackages: input.workPackages, dependencies: input.dependencies, delays, today: input.today })
  const rejected = run(base)
  const approved = run([...base, ...mine])

  const moved: DecisionMove[] = []
  for (const a of approved.items) {
    const r = rejected.byId[a.id]
    if (!r || a.forecastEnd === null || r.forecastEnd === null || a.forecastEnd === r.forecastEnd) continue
    moved.push({
      id: a.id,
      wpNumber: a.wpNumber,
      title: a.title,
      endIfRejected: r.forecastEnd,
      endIfApproved: a.forecastEnd,
      days: a.forecastEnd - r.forecastEnd,
      critical: a.critical,
    })
  }
  moved.sort((x, y) => y.days - x.days || x.wpNumber.localeCompare(y.wpNumber))

  const delivery = toDay(input.plannedDelivery)
  const late = (finish: number | null) =>
    delivery === null || finish === null ? null : Math.max(0, finish - delivery)

  const readyDay = (s: ScheduleResult, stage: DecisionStage): number | null => {
    let ready: number | null = null
    for (const c of stage.conditions) {
      if (c.type !== 'WORK_PACKAGE_COMPLETE' || !c.id) continue
      const end = s.byId[c.id]?.forecastEnd ?? null
      if (end !== null) ready = ready === null ? end : Math.max(ready, end)
    }
    return ready
  }
  const stages: DecisionStageImpact[] = []
  for (const st of input.stages ?? []) {
    if (st.status === 'PAID' || st.status === 'CANCELLED') continue
    const readyIfRejected = readyDay(rejected, st)
    const readyIfApproved = readyDay(approved, st)
    if (readyIfApproved === null || readyIfApproved === readyIfRejected) continue
    const due = toDay(st.due_date)
    stages.push({
      id: st.id,
      title: st.title,
      amount: st.amount,
      currency: st.currency ?? 'EUR',
      dueDate: due,
      readyIfRejected,
      readyIfApproved,
      missesDueDate: due !== null && readyIfApproved > due && (readyIfRejected === null || readyIfRejected <= due),
    })
  }

  const approvedSoFar = others
    .filter((c) => APPROVED_CO.has(c.status))
    .reduce((sum, c) => sum + (Number(c.cost_delta) || 0), 0)
  const contingency = input.budget?.contingency ?? null
  const cost = Number(co.cost_delta) || 0
  const wpId = mine[0]?.work_package_id ?? null

  return {
    changeOrderId: co.id,
    coNumber: co.co_number,
    costDelta: cost,
    scheduleDeltaDays: co.schedule_delta_days ?? 0,
    workPackageId: wpId,
    placed: mine.length > 0,
    finishIfApproved: approved.forecastFinish,
    finishIfRejected: rejected.forecastFinish,
    finishDeltaDays:
      approved.forecastFinish !== null && rejected.forecastFinish !== null
        ? approved.forecastFinish - rejected.forecastFinish
        : null,
    plannedDelivery: delivery,
    lateIfApproved: late(approved.forecastFinish),
    lateIfRejected: late(rejected.forecastFinish),
    onCriticalPath: wpId !== null && Boolean(approved.byId[wpId]?.critical),
    moved,
    stages,
    budget: {
      locked: input.budget?.locked ?? null,
      contingency,
      approvedSoFar,
      contingencyLeftIfApproved: contingency === null ? null : contingency - approvedSoFar - cost,
    },
  }
}

/** The impact as plain sentences, for the agent's prompt and for tests. */
export function describeDecision(d: DecisionImpact): string[] {
  const out: string[] = []
  const eur = (n: number) => `€${Math.round(n).toLocaleString('en-GB')}`
  out.push(
    `Deciding ${d.coNumber}: ${d.costDelta ? eur(d.costDelta) : 'no cost'}` +
      `${d.scheduleDeltaDays ? `, ${d.scheduleDeltaDays} days of work` : ''}.`,
  )
  if (!d.placed) {
    if (d.scheduleDeltaDays) {
      out.push(`Its ${d.scheduleDeltaDays} days are not tied to a work package, so the plan cannot place them.`)
    }
  } else if (d.finishDeltaDays === 0) {
    out.push('Float absorbs it: approving does not move the project finish.')
  } else if (d.finishDeltaDays !== null && d.finishIfApproved !== null && d.finishIfRejected !== null) {
    out.push(
      `Approving moves the forecast finish from ${fromDay(d.finishIfRejected)} to ${fromDay(d.finishIfApproved)} ` +
        `(+${d.finishDeltaDays} days)${d.onCriticalPath ? '; its work package is on the critical path' : ''}.`,
    )
  }
  if (d.plannedDelivery !== null && d.lateIfApproved !== null) {
    if (d.lateIfApproved > 0 && !d.lateIfRejected) {
      out.push(`Approved, the project finishes ${d.lateIfApproved} days after the planned delivery of ${fromDay(d.plannedDelivery)}; rejected, it is on time.`)
    } else if (d.lateIfApproved > 0) {
      out.push(`Either way it is late against the planned delivery of ${fromDay(d.plannedDelivery)}: ${d.lateIfRejected} days rejected, ${d.lateIfApproved} approved.`)
    }
  }
  for (const m of d.moved.slice(0, 6)) {
    out.push(`${m.wpNumber} "${m.title}" would end ${fromDay(m.endIfApproved!)} instead of ${fromDay(m.endIfRejected!)} (+${m.days}).`)
  }
  if (d.moved.length > 6) out.push(`${d.moved.length - 6} more packages move.`)
  for (const s of d.stages) {
    out.push(
      `Payment stage "${s.title}" (${s.amount.toLocaleString('en-GB')} ${s.currency}) can be met from ${fromDay(s.readyIfApproved!)}` +
        (s.dueDate !== null ? `; it is due ${fromDay(s.dueDate)}${s.missesDueDate ? ', which approving makes impossible' : ''}` : '') +
        '.',
    )
  }
  if (d.budget.contingencyLeftIfApproved !== null) {
    out.push(
      `Contingency ${eur(d.budget.contingency!)}; approved change orders so far ${eur(d.budget.approvedSoFar)}; ` +
        `left after this one ${eur(d.budget.contingencyLeftIfApproved)}` +
        `${d.budget.contingencyLeftIfApproved < 0 ? ' (over the contingency)' : ''}.`,
    )
  }
  return out
}

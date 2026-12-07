import { useMemo } from 'react'
import {
  useApprovals,
  useChangeOrders,
  usePaymentStatus,
  useDefects,
  useDependencies,
  useInspections,
  useProject,
  useWorkPackages,
} from './query-hooks'
import {
  computeSchedule,
  delaysFromChangeOrders,
  simulateDecision,
  toDay,
  type DecisionImpact,
  type DecisionStage,
  type ScheduleResult,
} from './schedule'
import { localToday } from './format'
import type { GanttLine, GanttMarker } from '@/components/gantt/Gantt'
import type { WorkPackageDependency } from './types'

export interface ProjectSchedule {
  schedule: ScheduleResult
  dependencies: WorkPackageDependency[]
  markers: GanttMarker[]
  lines: GanttLine[]
  isLoading: boolean
  error: unknown
  /** Refetch the queries the schedule is built from (after a failed load). */
  refetch: () => Promise<void>
  /**
   * The whole schedule as it would be with one package re-planned: what a
   * move will do to it, its successors and the finish, before it is saved.
   */
  predict: (workPackageId: string, plannedStart: string, plannedEnd: string) => ScheduleResult
}

/**
 * The project's schedule, derived from the world model.
 *
 * Bars come from work packages; what pushes them comes from dependencies and
 * from change orders (through the NCR that raised them). Inspections, owner
 * approvals and open NCRs become marks on the package they belong to. Nothing
 * here is stored: it is recomputed from the record every time it changes, so
 * the chart cannot disagree with the objects it is drawn from.
 */
export function useProjectSchedule(): ProjectSchedule {
  const project = useProject()
  const wps = useWorkPackages()
  const deps = useDependencies()
  const cos = useChangeOrders()
  const defects = useDefects()
  const inspections = useInspections()
  const approvals = useApprovals()

  const today = localToday()
  // Stable across renders (TanStack Query), so safe as memo dependencies.
  const { refetch: refetchProject } = project
  const { refetch: refetchWps } = wps
  const { refetch: refetchDeps } = deps

  return useMemo(() => {
    const workPackages = wps.data ?? []
    const dependencies = deps.data ?? []
    const changeOrders = cos.data ?? []
    const defectRows = defects.data ?? []

    const delays = delaysFromChangeOrders(changeOrders, defectRows)
    const schedule = computeSchedule({ workPackages, dependencies, delays, today })
    const predict = (id: string, plannedStart: string, plannedEnd: string) =>
      computeSchedule({
        workPackages: workPackages.map((w) => (w.id === id ? { ...w, planned_start: plannedStart, planned_end: plannedEnd } : w)),
        dependencies,
        delays,
        today,
      })

    const markers: GanttMarker[] = []

    for (const insp of inspections.data ?? []) {
      const day = toDay(insp.actual_date ?? insp.scheduled_date)
      if (day === null || !insp.work_package_id) continue
      markers.push({
        workPackageId: insp.work_package_id,
        day,
        kind: 'inspection',
        label: `${insp.inspection_number} · ${insp.title} · ${insp.result.replace(/_/g, ' ')}`,
        tone:
          insp.result === 'PASS' ? 'ok'
          : insp.result === 'CONDITIONAL_PASS' ? 'warn'
          : insp.result === 'FAIL' ? 'bad'
          : 'neutral',
      })
    }

    // An owner decision gates the package its change order came from.
    const coById = new Map(changeOrders.map((c) => [c.id, c]))
    const wpForDefect = new Map(defectRows.map((d) => [d.id, d.work_package_id]))
    for (const a of approvals.data ?? []) {
      if (a.status !== 'PENDING' || !a.deadline || !a.change_order_id) continue
      const co = coById.get(a.change_order_id)
      const wpId = co?.defect_record_id ? wpForDefect.get(co.defect_record_id) : null
      const day = toDay(a.deadline)
      if (!wpId || day === null) continue
      markers.push({
        workPackageId: wpId,
        day,
        kind: 'gate',
        label: `${a.approval_number} · owner decision due`,
        tone: day < schedule.today ? 'bad' : 'warn',
      })
    }

    for (const d of defectRows) {
      if (d.status === 'CLOSED' || !d.work_package_id) continue
      const day = toDay(d.discovered_date)
      if (day === null) continue
      markers.push({
        workPackageId: d.work_package_id,
        day,
        kind: 'ncr',
        label: `${d.ncr_number} · ${d.title} · ${d.severity}`,
        tone: d.severity === 'CRITICAL' || d.severity === 'HIGH' ? 'bad' : 'warn',
      })
    }

    const lines: GanttLine[] = [{ day: schedule.today, label: 'Today', tone: 'today' }]
    const p = project.data
    const ps = toDay(p?.planned_start)
    const pd = toDay(p?.planned_delivery)
    if (ps !== null) lines.push({ day: ps, label: 'Project planned start', tone: 'plan', edge: 'start' })
    if (pd !== null) lines.push({ day: pd, label: 'Planned delivery', tone: 'plan', edge: 'end' })
    if (schedule.forecastFinish !== null && schedule.forecastFinish !== pd) {
      lines.push({ day: schedule.forecastFinish, label: 'Forecast finish', tone: 'forecast', edge: 'end' })
    }
    if (schedule.baselineFinish !== null && schedule.baselineFinish !== schedule.forecastFinish) {
      lines.push({ day: schedule.baselineFinish, label: 'Baseline finish', tone: 'baseline', edge: 'end' })
    }

    return {
      schedule,
      dependencies,
      markers,
      lines,
      predict,
      isLoading: project.isLoading || wps.isLoading || deps.isLoading,
      error: project.error ?? wps.error ?? deps.error,
      refetch: async () => {
        await Promise.all([refetchProject(), refetchWps(), refetchDeps()])
      },
    }
  }, [
    project.data, project.isLoading, project.error,
    wps.data, wps.isLoading, wps.error,
    deps.data, deps.isLoading, deps.error,
    cos.data, defects.data, inspections.data, approvals.data,
    today, refetchProject, refetchWps, refetchDeps,
  ])
}

/**
 * "Simulate before you approve": what deciding a change order does to the
 * finish, the packages after it, the payment stages and the contingency.
 *
 * Returns a function so a page with several pending approvals simulates each
 * from one read of the record. `withMoney` adds payment stages; pass it only
 * for people who may read payments (the payment_status read refuses others).
 */
export function useDecisionImpact(withMoney: boolean): {
  impactOf: (changeOrderId: string | null | undefined) => DecisionImpact | null
  isLoading: boolean
} {
  const project = useProject()
  const wps = useWorkPackages()
  const deps = useDependencies()
  const cos = useChangeOrders()
  const defects = useDefects()
  const payments = usePaymentStatus(withMoney)
  const today = localToday()

  return useMemo(() => {
    const stages: DecisionStage[] = (payments.data ?? [])
      .filter((p) => p.agreement.status === 'ACTIVE')
      .flatMap((p) =>
        p.milestones.map((m) => ({
          id: m.milestone.id,
          title: m.milestone.title,
          amount: Number(m.milestone.amount),
          currency: p.agreement.currency,
          due_date: m.milestone.due_date,
          status: m.milestone.status,
          conditions: m.conditions.map((c) => ({ type: c.type, id: c.id })),
        })),
      )
    const p = project.data
    const impactOf = (changeOrderId: string | null | undefined) => {
      if (!changeOrderId || !wps.data || !cos.data) return null
      try {
        return simulateDecision({
          workPackages: wps.data,
          dependencies: deps.data ?? [],
          changeOrders: cos.data,
          defects: defects.data ?? [],
          today,
          changeOrderId,
          plannedDelivery: p?.planned_delivery ?? null,
          budget: p ? { locked: p.budget_locked ?? null, contingency: p.budget_contingency ?? null } : undefined,
          stages,
        })
      } catch (err) {
        // A simulation is advice: a bad row must not take the approval page down.
        console.error('decision simulation failed', err)
        return null
      }
    }
    return {
      impactOf,
      isLoading: project.isLoading || wps.isLoading || deps.isLoading || cos.isLoading || defects.isLoading,
    }
  }, [
    project.data, project.isLoading, wps.data, wps.isLoading, deps.data, deps.isLoading,
    cos.data, cos.isLoading, defects.data, defects.isLoading, payments.data, today,
  ])
}

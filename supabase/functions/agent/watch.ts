// What the agent watches for, and the fixes it can bring (ROADMAP Dec 2026).
//
// Pure functions over the schedule engine, so agent-watch can find a slip or
// a late part and simulate the fix before it writes a word, and the tests can
// check both without a database. Like schedule.ts, no runtime-specific APIs.
//
// A proposal is never applied here: it is written on a note, and a person
// presses Apply. The app allows only the Actions listed in PROPOSAL_ACTIONS,
// and the Action checks the person's permission when it runs.

import {
  computeSchedule,
  fromDay,
  toDay,
  type ScheduleDelay,
  type ScheduleDependency,
  type ScheduleResult,
  type ScheduleWorkPackage,
} from "./schedule.ts";

export const PROPOSAL_ACTIONS = ["action_reschedule_work_package"] as const;

export type WatchProposal =
  | {
    kind: "action";
    action: (typeof PROPOSAL_ACTIONS)[number];
    params: Record<string, string | number | boolean | null>;
    label: string;
    /** What it does to the plan, from the engine. */
    effect: string;
  }
  | { kind: "link"; href: string; label: string };

export interface PlanInput {
  workPackages: ScheduleWorkPackage[];
  dependencies: ScheduleDependency[];
  delays: ScheduleDelay[];
  today: string;
}

const run = (p: PlanInput, workPackages = p.workPackages) =>
  computeSchedule({ workPackages, dependencies: p.dependencies, delays: p.delays, today: p.today });

/**
 * Re-plan one package (not started) to begin no earlier than `earliest`,
 * keeping its planned duration, and say what that does to the finish.
 */
export function replanAfter(
  plan: PlanInput,
  base: ScheduleResult,
  wpId: string,
  earliest: number,
  reason: string,
): { proposal: WatchProposal; finishBefore: number | null; finishAfter: number | null } | null {
  const it = base.byId[wpId];
  if (!it || it.started || it.complete || it.plannedStart === null || it.plannedEnd === null || it.forecastStart === null) {
    return null;
  }
  const duration = it.plannedEnd - it.plannedStart;
  const start = Math.max(earliest, it.forecastStart);
  const end = start + duration;
  const startIso = fromDay(start);
  const endIso = fromDay(end);
  const after = run(
    plan,
    plan.workPackages.map((w) => (w.id === wpId ? { ...w, planned_start: startIso, planned_end: endIso } : w)),
  );
  const finishBefore = base.forecastFinish;
  const finishAfter = after.forecastFinish;
  const delta = finishBefore !== null && finishAfter !== null ? finishAfter - finishBefore : null;
  const effect = delta === null
    ? "The finish cannot be forecast."
    : delta === 0
    ? `The project finish stays ${fromDay(finishBefore!)}.`
    : `The project finish moves from ${fromDay(finishBefore!)} to ${fromDay(finishAfter!)} (+${delta} days).`;
  return {
    finishBefore,
    finishAfter,
    proposal: {
      kind: "action",
      action: "action_reschedule_work_package",
      params: { p_work_package_id: wpId, p_planned_start: startIso, p_planned_end: endIso, p_reason: reason },
      label: `Start ${it.wpNumber} on ${startIso}`,
      effect,
    },
  };
}

// ─── Late parts ──────────────────────────────────────────────────────────────

export interface WatchOrder {
  id: string;
  part_id: string;
  part_name: string;
  work_package_id: string | null;
  supplier: string | null;
  expected_on: string | null;
  received_on: string | null;
  cancelled_at: string | null;
}

export interface LatePart {
  order: WatchOrder;
  wpId: string;
  wpNumber: string;
  wpTitle: string;
  /** The day the work can start, per the forecast. */
  needDay: number;
  expectedDay: number | null;
  /** Days the part arrives after the work could begin (0 when only the delivery is overdue). */
  daysLate: number;
  /** Expected date passed and nothing received. */
  deliveryOverdue: boolean;
  critical: boolean;
  fix: ReturnType<typeof replanAfter>;
}

/**
 * Orders that will not be on board when their work package can start, and
 * orders whose expected date has passed with nothing received. Work already
 * under way is left out: it is too late to plan around the part.
 */
export function findLateParts(plan: PlanInput, base: ScheduleResult, orders: WatchOrder[]): LatePart[] {
  const out: LatePart[] = [];
  for (const o of orders) {
    if (o.received_on || o.cancelled_at || !o.work_package_id) continue;
    const it = base.byId[o.work_package_id];
    if (!it || it.complete || it.started || it.forecastStart === null) continue;
    const expected = toDay(o.expected_on);
    const deliveryOverdue = expected !== null && expected < base.today;
    // A part arriving on day D is fitted from D + 1.
    const daysLate = expected === null ? 0 : Math.max(0, expected + 1 - it.forecastStart);
    if (daysLate === 0 && !deliveryOverdue) continue;
    out.push({
      order: o,
      wpId: it.id,
      wpNumber: it.wpNumber,
      wpTitle: it.title,
      needDay: it.forecastStart,
      expectedDay: expected,
      daysLate,
      deliveryOverdue,
      critical: it.critical,
      fix: daysLate > 0
        ? replanAfter(plan, base, it.id, expected! + 1, `Waiting on ${o.part_name}${o.supplier ? ` from ${o.supplier}` : ""}, expected ${o.expected_on}`)
        : null,
    });
  }
  return out.sort((a, b) => Number(b.critical) - Number(a.critical) || b.daysLate - a.daysLate);
}

export function describeLatePart(l: LatePart): string {
  const who = `${l.order.part_name}${l.order.supplier ? ` from ${l.order.supplier}` : ""}`;
  const parts: string[] = [];
  if (l.daysLate > 0) {
    parts.push(
      `${who} is expected ${l.order.expected_on}, but ${l.wpNumber} "${l.wpTitle}" can start ${fromDay(l.needDay)}: ` +
        `${l.daysLate} days late${l.critical ? ", and the package is on the critical path" : ""}.`,
    );
  }
  if (l.deliveryOverdue) {
    parts.push(`${who} was expected ${l.order.expected_on} and has not been received; ${l.wpNumber} needs it.`);
  }
  if (l.fix?.proposal.kind === "action") parts.push(`Fix: ${l.fix.proposal.label}. ${l.fix.proposal.effect}`);
  return parts.join(" ");
}

// ─── The morning schedule watch ─────────────────────────────────────────────

export interface ScheduleWatch {
  facts: string[];
  proposals: WatchProposal[];
  /** Changes only when what was found changes; the note is deduped on it. */
  signature: string;
  /** Record ids by number, for the note's links. */
  refs: Array<{ number: string; id: string; title: string }>;
}

/**
 * What is going wrong with the plan this morning: late parts, critical work
 * that has not started, and the finish against the planned delivery. Empty
 * when nothing is (a quiet plan gets no note).
 */
export function watchSchedule(
  plan: PlanInput,
  orders: WatchOrder[],
  plannedDelivery: string | null,
  limit = 3,
): ScheduleWatch {
  const base = run(plan);
  const facts: string[] = [];
  const proposals: WatchProposal[] = [];
  const sig: string[] = [];
  const refs: ScheduleWatch["refs"] = [];

  for (const l of findLateParts(plan, base, orders).slice(0, limit)) {
    facts.push(describeLatePart(l));
    if (l.fix) proposals.push(l.fix.proposal);
    sig.push(`part:${l.order.id}:${l.expectedDay}:${l.needDay}`);
    refs.push({ number: l.wpNumber, id: l.wpId, title: l.wpTitle });
  }

  const lateCritical = base.items.filter((i) => i.lateStart && i.critical);
  for (const it of lateCritical.slice(0, limit)) {
    facts.push(
      `${it.wpNumber} "${it.title}" was planned to start ${fromDay(it.plannedStart!)} and has not started; it is on the critical path, ` +
        `so every day it waits moves the finish.`,
    );
    sig.push(`late:${it.id}:${it.plannedStart}`);
    refs.push({ number: it.wpNumber, id: it.id, title: it.title });
  }
  if (lateCritical.length > limit) facts.push(`${lateCritical.length - limit} more critical packages have not started on time.`);

  const delivery = toDay(plannedDelivery);
  if (delivery !== null && base.forecastFinish !== null && base.forecastFinish > delivery) {
    const late = base.forecastFinish - delivery;
    facts.push(`The forecast finish is ${fromDay(base.forecastFinish)}, ${late} days after the planned delivery of ${plannedDelivery}.`);
    // Weekly granularity: the finish of a late project moves every day, and a
    // note a day saying so would be noise.
    sig.push(`finish:${Math.floor(base.forecastFinish / 7)}`);
  }

  return { facts, proposals: proposals.slice(0, limit), signature: sig.join("|"), refs };
}

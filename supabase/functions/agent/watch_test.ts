// Run with: deno test supabase/functions/agent/watch_test.ts
import { findLateParts, watchSchedule, type WatchOrder } from "./watch.ts";
import { computeSchedule, fromDay } from "./schedule.ts";

const wp = (id: string, ps: string, pe: string, extra: Record<string, unknown> = {}) => ({
  id, wp_number: id, title: id, discipline: "MECHANICAL", status: "SCOPED",
  planned_start: ps, planned_end: pe, actual_start: null, actual_end: null,
  baseline_start: null, baseline_end: null, ...extra,
});
const order = (extra: Partial<WatchOrder> = {}): WatchOrder => ({
  id: "o1", part_id: "p1", part_name: "Genset", work_package_id: "A", supplier: "Onan",
  expected_on: "2027-01-20", received_on: null, cancelled_at: null, ...extra,
});
function eq(a: unknown, b: unknown, msg: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
}
const plan = {
  today: "2027-01-01",
  workPackages: [wp("A", "2027-01-10", "2027-01-14"), wp("B", "2027-01-15", "2027-01-19"), wp("C", "2027-01-10", "2027-01-11")],
  dependencies: [{ predecessor_id: "A", successor_id: "B", kind: "FS", lag_days: 0 }],
  delays: [],
};

Deno.test("a part expected after its package can start is late, with a simulated fix", () => {
  const base = computeSchedule(plan);
  const [l] = findLateParts(plan, base, [order()]);
  eq([l.daysLate, l.critical, l.deliveryOverdue], [11, true, false], "late by 11, critical");
  const p = l.fix!.proposal;
  if (p.kind !== "action") throw new Error("expected an action");
  eq([p.params.p_planned_start, p.params.p_planned_end], ["2027-01-21", "2027-01-25"], "starts the day after arrival, keeps duration");
  eq([fromDay(l.fix!.finishBefore!), fromDay(l.fix!.finishAfter!)], ["2027-01-19", "2027-01-30"], "finish moves with B");
  if (!p.effect.includes("+11 days")) throw new Error(p.effect);
});

Deno.test("on-time, received, cancelled and started orders are not flagged", () => {
  const base = computeSchedule(plan);
  const ok = [
    order({ id: "a", expected_on: "2027-01-08" }),
    order({ id: "b", received_on: "2026-12-30" }),
    order({ id: "c", cancelled_at: "2026-12-30" }),
    order({ id: "d", work_package_id: null }),
  ];
  eq(findLateParts(plan, base, ok).length, 0, "nothing late");
  const started = { ...plan, workPackages: [wp("A", "2027-01-10", "2027-01-14", { status: "ACTIVE", actual_start: "2026-12-30" })] };
  eq(findLateParts(started, computeSchedule(started), [order()]).length, 0, "work under way is left out");
});

Deno.test("overdue delivery is flagged even when there is still time", () => {
  const p2 = { ...plan, today: "2027-01-05" };
  const [l] = findLateParts(p2, computeSchedule(p2), [order({ expected_on: "2027-01-03" })]);
  eq([l.daysLate, l.deliveryOverdue, l.fix], [0, true, null], "overdue, no re-plan needed");
});

Deno.test("watchSchedule: facts, proposals, a stable signature, and nothing on a quiet plan", () => {
  const w = watchSchedule(plan, [order()], "2027-01-25");
  eq(w.proposals.length, 1, "one fix");
  if (!w.facts[0].includes("11 days late")) throw new Error(w.facts[0]);
  eq(w.signature, watchSchedule(plan, [order()], "2027-01-25").signature, "stable");
  const quiet = watchSchedule(plan, [], "2027-02-01");
  eq([quiet.facts.length, quiet.proposals.length, quiet.signature], [0, 0, ""], "quiet");
  const lateStart = watchSchedule({ ...plan, today: "2027-01-12" }, [], "2027-01-19");
  if (!lateStart.facts.some((f) => f.includes("has not started"))) throw new Error(JSON.stringify(lateStart.facts));
  if (!lateStart.facts.some((f) => f.includes("after the planned delivery"))) throw new Error(JSON.stringify(lateStart.facts));
});

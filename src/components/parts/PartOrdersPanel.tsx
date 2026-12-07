import { useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, PackageCheck, Truck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DateField } from '@/components/ui/date-field'
import { day, localToday } from '@/lib/format'
import { fromDay, toDay } from '@/lib/schedule'
import { useProjectSchedule } from '@/lib/use-schedule'
import {
  usePartOrders,
  usePermissions,
  useRecordPartOrder,
  useUpdatePartOrder,
  useWorkPackages,
} from '@/lib/query-hooks'
import type { PartOrder } from '@/lib/db'
import type { Part } from '@/lib/types'

// Orders for a part on this project (migration 050): who supplies it, when it
// is expected, and the work package that cannot start without it. The late
// flag here is the same test agent-watch runs: the part arrives on or after
// the day the package can start, per the forecast on the schedule.

const muted = { color: 'hsl(var(--muted-foreground))' }
const bad = { color: 'hsl(var(--destructive))' }
const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

function OrderRow({ order, wpLabel, canUpdate }: { order: PartOrder; wpLabel: string | null; canUpdate: boolean }) {
  const update = useUpdatePartOrder()
  const { schedule } = useProjectSchedule()
  const [editing, setEditing] = useState(false)
  const [expected, setExpected] = useState(order.expected_on ?? '')

  const it = order.work_package_id ? schedule.byId[order.work_package_id] : undefined
  const expectedDay = toDay(order.expected_on)
  const open = !order.received_on && !order.cancelled_at
  const daysLate =
    open && it && !it.started && !it.complete && it.forecastStart !== null && expectedDay !== null
      ? Math.max(0, expectedDay + 1 - it.forecastStart)
      : 0
  const overdue = open && expectedDay !== null && expectedDay < schedule.today

  const status = order.cancelled_at
    ? `Cancelled: ${order.cancelled_reason ?? ''}`
    : order.received_on
      ? `Received ${day(order.received_on)}`
      : order.expected_on
        ? `Expected ${day(order.expected_on)}`
        : 'No expected date'

  return (
    <div className="border-b pb-2 text-sm last:border-b-0" style={{ borderColor: 'hsl(var(--border))' }} data-testid="part-order">
      <div className="flex items-start gap-2">
        {order.received_on ? (
          <PackageCheck size={15} className="mt-0.5 shrink-0" style={{ color: 'hsl(var(--success))' }} />
        ) : (
          <Truck size={15} className="mt-0.5 shrink-0" style={muted} />
        )}
        <div className="min-w-0 flex-1">
          <div className="font-medium">
            {order.supplier ?? 'Supplier not given'}
            {order.reference && <span className="font-normal" style={muted}> · {order.reference}</span>}
          </div>
          <div className="text-xs" style={muted}>
            {[status, order.ordered_on && `ordered ${day(order.ordered_on)}`, wpLabel && `for ${wpLabel}`]
              .filter(Boolean)
              .join(' · ')}
          </div>
          {(daysLate > 0 || overdue) && (
            <div className="mt-0.5 flex items-center gap-1 text-xs" style={bad}>
              <AlertTriangle size={12} />
              {daysLate > 0 && it?.forecastStart != null
                ? `${daysLate} d after ${it.wpNumber} can start (${day(fromDay(it.forecastStart))})`
                : 'Expected date passed, not received'}
              {daysLate > 0 && overdue ? '; expected date passed' : ''}
            </div>
          )}
        </div>
        {canUpdate && open && !editing && (
          <div className="flex shrink-0 gap-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              disabled={update.isPending}
              onClick={() =>
                update.mutate(
                  { orderId: order.id, receivedOn: localToday() },
                  { onError: (e) => toast.error(errorText(e, 'Could not record it')) },
                )
              }
            >
              Received
            </Button>
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setEditing(true)}>
              Date
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              onClick={() => {
                const reason = window.prompt('Why is the order cancelled? (kept in the record)')
                if (!reason) return
                update.mutate(
                  { orderId: order.id, cancel: true, reason },
                  { onError: (e) => toast.error(errorText(e, 'Could not cancel it')) },
                )
              }}
            >
              Cancel
            </Button>
          </div>
        )}
      </div>
      {editing && (
        <div className="mt-2 flex flex-wrap items-end gap-2 pl-6">
          <div className="flex flex-col gap-1">
            <Label className="text-xs">New expected date</Label>
            <DateField value={expected} onChange={setExpected} size="sm" aria-label="New expected date" />
          </div>
          <Button
            size="sm"
            className="h-8"
            disabled={!expected || update.isPending}
            onClick={() => {
              const reason = window.prompt('Why did the date move? (optional, kept in the record)') ?? undefined
              update.mutate(
                { orderId: order.id, expectedOn: expected, reason: reason || null },
                {
                  onSuccess: () => setEditing(false),
                  onError: (e) => toast.error(errorText(e, 'Could not move the date')),
                },
              )
            }}
          >
            Save
          </Button>
          <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditing(false)}>
            Back
          </Button>
        </div>
      )}
    </div>
  )
}

export default function PartOrdersPanel({ part }: { part: Part }) {
  const { data: orders = [], isLoading, error } = usePartOrders(part.id)
  const { data: wps = [] } = useWorkPackages()
  const { can } = usePermissions()
  const record = useRecordPartOrder()
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ supplier: '', reference: '', wp: '', ordered: localToday(), expected: '' })

  const wpLabel = (id: string | null) => {
    const w = id ? wps.find((x) => x.id === id) : null
    return w ? `${w.wp_number} ${w.title}` : null
  }
  const mayRecord = can('action_record_part_order') && !part.removed_at

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs" style={muted}>
        Orders on this project. Say which work package needs the part and when it is expected: the agent warns
        when it will arrive after the work can start, and offers to move the work.
      </p>
      {isLoading && <p className="text-sm" style={muted}>Loading…</p>}
      {error && <p className="text-sm" style={bad}>{errorText(error, 'Could not load the orders')}</p>}
      {!isLoading && !error && orders.length === 0 && <p className="text-sm" style={muted}>No orders recorded.</p>}
      {orders.map((o) => (
        <OrderRow key={o.id} order={o} wpLabel={wpLabel(o.work_package_id)} canUpdate={can('action_update_part_order')} />
      ))}

      {mayRecord && !adding && (
        <Button size="sm" variant="outline" className="self-start" onClick={() => setAdding(true)}>
          Record an order
        </Button>
      )}
      {mayRecord && adding && (
        <form
          className="grid gap-2 rounded-md border p-3 sm:grid-cols-2"
          style={{ borderColor: 'hsl(var(--border))' }}
          onSubmit={(e) => {
            e.preventDefault()
            record.mutate(
              {
                partId: part.id,
                workPackageId: form.wp || null,
                supplier: form.supplier.trim() || null,
                reference: form.reference.trim() || null,
                orderedOn: form.ordered || null,
                expectedOn: form.expected || null,
              },
              {
                onSuccess: () => {
                  setAdding(false)
                  setForm({ supplier: '', reference: '', wp: '', ordered: localToday(), expected: '' })
                },
                onError: (err) => toast.error(errorText(err, 'Could not record the order')),
              },
            )
          }}
        >
          <div className="flex flex-col gap-1">
            <Label htmlFor="po-supplier" className="text-xs">Supplier</Label>
            <Input id="po-supplier" value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="po-ref" className="text-xs">Order reference</Label>
            <Input id="po-ref" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          </div>
          <div className="flex flex-col gap-1 sm:col-span-2">
            <Label htmlFor="po-wp" className="text-xs">Needed for</Label>
            <select
              id="po-wp"
              className="h-9 rounded-md border bg-transparent px-2 text-sm shadow-sm"
              style={{ borderColor: 'hsl(var(--border))' }}
              value={form.wp}
              onChange={(e) => setForm({ ...form, wp: e.target.value })}
            >
              <option value="">No work package (a spare)</option>
              {wps
                .filter((w) => w.status !== 'COMPLETE')
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.wp_number} {w.title}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs">Ordered</Label>
            <DateField value={form.ordered} onChange={(v) => setForm({ ...form, ordered: v })} aria-label="Ordered" />
          </div>
          <div className="flex flex-col gap-1">
            <Label className="text-xs">Expected</Label>
            <DateField value={form.expected} onChange={(v) => setForm({ ...form, expected: v })} clearable aria-label="Expected" />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" size="sm" disabled={record.isPending}>
              Record order
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Back
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

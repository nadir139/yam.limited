-- Migration 055: the decision record (YAM-KNOWLEDGE §67).
--
-- What was proposed, by whom (a person or the agent), what it would have cost
-- or moved, and what a person then decided, when, how fast and why. The audit
-- log (world_model_events) already says what changed; it does not keep the
-- proposal next to the decision, so "the owner rejects agent reschedules that
-- move a critical package more than a week" cannot be read from it. This
-- record is the structured operational history the twin learns from.
--
-- 1. world_model_events.via: 'agent' when the write came through the agent
--    (its PostgREST requests carry `x-yam-via: agent`), 'app' when a signed-in
--    person made it in the app, null for system jobs. Every Action is stamped
--    without being changed, through the column default.
-- 2. decisions: one row per decided proposal. Append-only: no UPDATE or DELETE
--    for anyone but the owner (demo_purge).
-- 3. Owner approvals are recorded by a trigger on APPROVAL_DECISION events, so
--    every path (approval queue, change order page, agent) is caught. Past
--    decisions are backfilled.
-- 4. Agent fixes: action_apply_agent_proposal reads the proposal from the note
--    itself (never from the caller), runs it and records ACCEPTED in the same
--    transaction; action_dismiss_agent_proposal records REJECTED. A proposal is
--    decided once.
-- 5. demo_purge deletes a visitor's decisions first.
--
-- Applied to project xgpdfefxarllgykjbppn as decision_record, then
-- decision_record_schedule_days (insert_agent_decision reads the effect text).

-- 1. Where a write came from ----------------------------------------------------

create or replace function public.request_via()
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case
    when lower(coalesce(current_setting('request.headers', true)::json ->> 'x-yam-via', '')) = 'agent' then 'agent'
    when auth.uid() is not null then 'app'
    else null
  end;
$$;

comment on function public.request_via() is
  'agent when the request carries x-yam-via: agent (the agent Edge Function), app for a signed-in person, null for system jobs. Self-declared by the client: it labels the caller''s own writes, it grants nothing.';

alter table public.world_model_events
  add column if not exists via text default public.request_via();

comment on column public.world_model_events.via is
  'agent | app | null (system). Set by default from request_via(); see migration 055.';

-- 2. The record -----------------------------------------------------------------

create table if not exists public.decisions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  -- The boat the decision was about, so the record can travel with her.
  vessel_id uuid references public.vessels(id),
  kind text not null check (kind in ('OWNER_APPROVAL', 'AGENT_PROPOSAL')),

  -- What was decided on.
  subject_type public.object_type not null,
  subject_id uuid not null,
  subject_number text,

  -- The proposal, as it stood when it was put to a person.
  proposed_by_agent boolean not null,
  proposed_by_name text,
  proposed_at timestamptz not null,
  proposal jsonb not null,
  cost_amount numeric,
  schedule_days integer,
  agent_note_id uuid references public.agent_notes(id),
  proposal_index integer,

  -- The decision.
  outcome text not null check (outcome in ('ACCEPTED', 'REJECTED')),
  decided_by uuid,
  decided_by_name text not null,
  decided_by_role text,
  decided_via text check (decided_via in ('app', 'agent')),
  decided_at timestamptz not null default now(),
  reason text,
  -- What was actually run, and the event it wrote (null when rejected).
  executed_action text,
  executed_params jsonb,
  result_event_id uuid references public.world_model_events(id),

  created_at timestamptz not null default now(),

  constraint decisions_agent_proposal_shape check (
    kind <> 'AGENT_PROPOSAL' or (agent_note_id is not null and proposal_index is not null)
  )
);

-- A proposal is decided once; an approval is decided once.
create unique index if not exists decisions_one_per_proposal
  on public.decisions (agent_note_id, proposal_index) where agent_note_id is not null;
create unique index if not exists decisions_one_per_approval
  on public.decisions (subject_id) where kind = 'OWNER_APPROVAL';
create index if not exists decisions_project_decided_idx on public.decisions (project_id, decided_at desc);
create index if not exists decisions_vessel_idx on public.decisions (vessel_id) where vessel_id is not null;

comment on table public.decisions is
  'The decision record (migration 055): each proposal put to a person, with its cost and schedule effect, and the outcome, who decided, how fast and why. Append-only.';

alter table public.decisions enable row level security;

drop policy if exists decisions_read on public.decisions;
create policy decisions_read on public.decisions
  for select to authenticated using (is_project_member(project_id));

-- Written only by the definer functions below; nobody edits or deletes one.
revoke all on public.decisions from public, anon, authenticated;
grant select on public.decisions to authenticated;

-- 3. Owner approvals ------------------------------------------------------------

create or replace function public.record_approval_decision(p_event world_model_events)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  a owner_approvals;
  co change_orders;
  first_event world_model_events;
  v_status text := p_event.after_state ->> 'status';
begin
  if v_status not in ('APPROVED', 'REJECTED') then
    return;
  end if;
  select * into a from owner_approvals where id = p_event.object_id;
  if not found then
    return;
  end if;
  if a.change_order_id is not null then
    select * into co from change_orders where id = a.change_order_id;
  end if;
  -- Who put it to the owner, and through what: the first event on the approval
  -- (APPROVAL_REQUESTED, usually cascaded from the change order).
  select * into first_event from world_model_events
   where object_id = a.id and id <> p_event.id
   order by triggered_at
   limit 1;

  insert into decisions (
    project_id, vessel_id, kind,
    subject_type, subject_id, subject_number,
    proposed_by_agent, proposed_by_name, proposed_at, proposal,
    cost_amount, schedule_days,
    outcome, decided_by, decided_by_name, decided_by_role, decided_via, decided_at, reason,
    executed_action, executed_params, result_event_id
  ) values (
    a.project_id,
    (select vessel_id from projects where id = a.project_id),
    'OWNER_APPROVAL',
    'OWNER_APPROVAL', a.id, a.approval_number,
    coalesce(first_event.via = 'agent', false),
    coalesce(a.requested_by, first_event.triggered_by_name),
    coalesce(first_event.triggered_at, a.created_at),
    jsonb_strip_nulls(jsonb_build_object(
      'title', a.title,
      'description', a.description,
      'tier', a.tier,
      'deadline', a.deadline,
      'change_order', case when co.id is not null then jsonb_build_object(
        'id', co.id, 'co_number', co.co_number, 'title', co.title,
        'trigger_type', co.trigger_type, 'cost_delta', co.cost_delta,
        'schedule_delta_days', co.schedule_delta_days,
        'defect_record_id', co.defect_record_id
      ) end
    )),
    coalesce(a.cost_amount, co.cost_delta),
    co.schedule_delta_days,
    case when v_status = 'APPROVED' then 'ACCEPTED' else 'REJECTED' end,
    nullif(p_event.triggered_by, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(p_event.triggered_by_name, a.approver_name, 'Unknown'),
    (select role::text from project_members m
      where m.project_id = a.project_id and m.status <> 'LEFT'
        and lower(m.email) = lower((select email from auth.users u where u.id = p_event.triggered_by))
      limit 1),
    case when p_event.via in ('app', 'agent') then p_event.via end,
    p_event.triggered_at,
    a.decision_notes,
    'action_decide_approval',
    jsonb_build_object('p_approval_id', a.id, 'p_decision', v_status),
    p_event.id
  )
  on conflict do nothing;
end;
$$;

revoke all on function public.record_approval_decision(world_model_events) from public, anon, authenticated;

create or replace function public.decisions_on_event()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.event_type = 'APPROVAL_DECISION' and new.object_type = 'OWNER_APPROVAL' then
    perform record_approval_decision(new);
  end if;
  return new;
end;
$$;

revoke all on function public.decisions_on_event() from public, anon, authenticated;

drop trigger if exists decisions_after_event on public.world_model_events;
create trigger decisions_after_event
  after insert on public.world_model_events
  for each row execute function public.decisions_on_event();

-- Backfill: every approval already decided. Oldest decision event per approval.
do $$
declare
  e world_model_events;
begin
  for e in
    select distinct on (object_id) *
      from world_model_events
     where event_type = 'APPROVAL_DECISION' and object_type = 'OWNER_APPROVAL'
     order by object_id, triggered_at
  loop
    perform record_approval_decision(e);
  end loop;
end;
$$;

-- 4. Agent fixes ----------------------------------------------------------------

-- The Actions a note may carry and a person may apply from it. Matches the
-- allow-list in src/components/agent/NoteProposals.tsx.
create or replace function public.agent_proposal_allowed(p_action text)
returns boolean
language sql
immutable
as $$
  select p_action in ('action_reschedule_work_package');
$$;

-- The fix at that position on the note, checked: the note is on one of the
-- caller's projects, the fix is an allowed Action, and it is not yet decided.
create or replace function public.agent_proposal_at(p_note_id uuid, p_index integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  n agent_notes;
  p jsonb;
begin
  select * into n from agent_notes where id = p_note_id;
  if not found or not is_project_member(n.project_id) then
    raise exception 'No agent note with that id on your projects' using errcode = 'P0001';
  end if;
  p := n.proposals -> p_index;
  if p is null or p ->> 'kind' <> 'action' then
    raise exception 'That note has no fix at position %', p_index using errcode = 'P0001';
  end if;
  if not agent_proposal_allowed(p ->> 'action') then
    raise exception '% cannot be run from a note', p ->> 'action' using errcode = 'P0001';
  end if;
  if exists (select 1 from decisions where agent_note_id = p_note_id and proposal_index = p_index) then
    raise exception 'That fix has already been decided' using errcode = 'P0001';
  end if;
  return p;
end;
$$;

revoke all on function public.agent_proposal_at(uuid, integer) from public, anon, authenticated;

create or replace function public.insert_agent_decision(
  n agent_notes,
  p_index integer,
  p jsonb,
  p_outcome text,
  p_reason text,
  p_event_id uuid
) returns decisions
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  d decisions;
  v_params jsonb := coalesce(p -> 'params', '{}'::jsonb);
begin
  insert into decisions (
    project_id, vessel_id, kind,
    subject_type, subject_id, subject_number,
    proposed_by_agent, proposed_by_name, proposed_at, proposal,
    cost_amount, schedule_days, agent_note_id, proposal_index,
    outcome, decided_by, decided_by_name, decided_by_role, decided_via, reason,
    executed_action, executed_params, result_event_id
  ) values (
    n.project_id,
    (select vessel_id from projects where id = n.project_id),
    'AGENT_PROPOSAL',
    coalesce(n.object_type, 'WORK_PACKAGE'::object_type),
    coalesce((v_params ->> 'p_work_package_id')::uuid, n.object_id, n.id),
    n.object_number,
    true, 'Agent', n.created_at,
    jsonb_strip_nulls(jsonb_build_object(
      'note_title', n.title, 'note_kind', n.kind,
      'action', p ->> 'action', 'params', v_params,
      'label', p ->> 'label', 'effect', p ->> 'effect'
    )),
    nullif(p ->> 'cost_amount', '')::numeric,
    -- agent-watch writes the finish effect as text ("... (+3 days)." or "The
    -- project finish stays ..."); a structured schedule_days wins when given.
    coalesce(
      nullif(p ->> 'schedule_days', '')::integer,
      (regexp_match(coalesce(p ->> 'effect', ''), '\(([+-]?\d+) days?\)'))[1]::integer,
      case when p ->> 'effect' like '%finish stays%' then 0 end
    ),
    n.id, p_index,
    p_outcome,
    nullif(current_actor_id(), '00000000-0000-0000-0000-000000000000'::uuid),
    current_actor_name(),
    current_actor_role(n.project_id)::text,
    request_via(),
    nullif(trim(coalesce(p_reason, '')), ''),
    case when p_outcome = 'ACCEPTED' then p ->> 'action' end,
    case when p_outcome = 'ACCEPTED' then v_params end,
    p_event_id
  )
  returning * into d;
  return d;
end;
$$;

revoke all on function public.insert_agent_decision(agent_notes, integer, jsonb, text, text, uuid) from public, anon, authenticated;

create or replace function public.action_apply_agent_proposal(
  p_note_id uuid,
  p_proposal_index integer,
  p_reason text default null
) returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  n agent_notes;
  p jsonb;
  v_params jsonb;
  v_result json;
  v_event_id uuid;
  d decisions;
begin
  p := agent_proposal_at(p_note_id, p_proposal_index);
  select * into n from agent_notes where id = p_note_id;
  v_params := coalesce(p -> 'params', '{}'::jsonb);

  -- Run the Action with the caller's own permissions. It checks them, writes
  -- its event and refuses what it would refuse anywhere else.
  if p ->> 'action' = 'action_reschedule_work_package' then
    v_result := action_reschedule_work_package(
      (v_params ->> 'p_work_package_id')::uuid,
      (v_params ->> 'p_planned_start')::date,
      (v_params ->> 'p_planned_end')::date,
      coalesce(nullif(trim(coalesce(p_reason, '')), ''), v_params ->> 'p_reason', 'Applied from an agent note')
    );
    select id into v_event_id from world_model_events
     where object_id = (v_params ->> 'p_work_package_id')::uuid
       and triggered_at = now()
       and cascade_from_event_id is null
     order by triggered_at desc
     limit 1;
  end if;

  d := insert_agent_decision(n, p_proposal_index, p, 'ACCEPTED', p_reason, v_event_id);
  return json_build_object('decision', row_to_json(d), 'result', v_result);
end;
$$;

create or replace function public.action_dismiss_agent_proposal(
  p_note_id uuid,
  p_proposal_index integer,
  p_reason text default null
) returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  n agent_notes;
  p jsonb;
  d decisions;
begin
  p := agent_proposal_at(p_note_id, p_proposal_index);
  select * into n from agent_notes where id = p_note_id;
  -- Only someone who could have applied it may turn it down.
  perform require_permission(p ->> 'action', n.project_id);
  d := insert_agent_decision(n, p_proposal_index, p, 'REJECTED', p_reason, null);
  return json_build_object('decision', row_to_json(d));
end;
$$;

revoke all on function public.action_apply_agent_proposal(uuid, integer, text) from public, anon;
revoke all on function public.action_dismiss_agent_proposal(uuid, integer, text) from public, anon;
grant execute on function public.action_apply_agent_proposal(uuid, integer, text) to authenticated;
grant execute on function public.action_dismiss_agent_proposal(uuid, integer, text) to authenticated;

-- In the registry, so /ontology lists them; not agent tools: a fix is a
-- person's call.
insert into public.ontology_actions (key, label, description, target_type, parameters, cascades, is_agent_usable)
values
  ('action_apply_agent_proposal', 'Apply an agent fix',
   'Run the fix an agent note proposes, exactly as proposed, with the person''s own permissions, and record the decision (ACCEPTED) with its proposal and the event it wrote.',
   'WORK_PACKAGE',
   '[{"name":"p_note_id","type":"uuid","required":true},{"name":"p_proposal_index","type":"integer","required":true},{"name":"p_reason","type":"text","required":false}]'::jsonb,
   array['WORK_PACKAGE'], false),
  ('action_dismiss_agent_proposal', 'Dismiss an agent fix',
   'Turn down the fix an agent note proposes and record the decision (REJECTED) with the reason, if given.',
   'WORK_PACKAGE',
   '[{"name":"p_note_id","type":"uuid","required":true},{"name":"p_proposal_index","type":"integer","required":true},{"name":"p_reason","type":"text","required":false}]'::jsonb,
   array[]::text[], false)
on conflict (key) do update
  set label = excluded.label, description = excluded.description, parameters = excluded.parameters,
      cascades = excluded.cascades, is_agent_usable = excluded.is_agent_usable;

-- 5. Demo purge -----------------------------------------------------------------

create or replace function public.demo_purge(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  s demo_sessions;
begin
  select * into s from demo_sessions where user_id = p_user_id;
  if not found then
    return;
  end if;
  delete from decisions where project_id = s.project_id;
  delete from log_day_crew where log_day_id in (select id from log_days where project_id = s.project_id or vessel_id = s.vessel_id);
  delete from rest_record_versions where rest_record_id in (select id from rest_records where project_id = s.project_id or vessel_id = s.vessel_id);
  delete from finance_allocations where transaction_id in (select id from finance_transactions where project_id = s.project_id or vessel_id = s.vessel_id);
  delete from finance_receipts where transaction_id in (select id from finance_transactions where project_id = s.project_id or vessel_id = s.vessel_id);
  delete from payment_milestones where agreement_id in (select id from payment_agreements where project_id = s.project_id or vessel_id = s.vessel_id);
  delete from finance_connection_secrets where connection_id in (select id from finance_connections where project_id = s.project_id or vessel_id = s.vessel_id);
  delete from action_items where project_id = s.project_id;
  delete from agent_notes where project_id = s.project_id;
  delete from part_readings where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from service_records where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from service_intervals where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from rest_records where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from crew_certificates where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from log_entries where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from log_days where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from orb_entries where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from aircraft_flights where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from crew where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from payment_agreements where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from finance_events where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from finance_transactions where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from finance_imports where project_id = s.project_id;
  delete from finance_accounts where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from finance_connections where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from part_references where project_id = s.project_id;
  delete from part_links where project_id = s.project_id;
  delete from part_connections where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from part_imports where project_id = s.project_id;
  delete from parts where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from spaces where project_id = s.project_id or vessel_id = s.vessel_id;
  delete from messages where project_id = s.project_id;
  delete from documents where project_id = s.project_id;
  delete from work_package_dependencies where project_id = s.project_id;
  delete from owner_approvals where project_id = s.project_id;
  delete from change_orders where project_id = s.project_id;
  delete from defect_records where project_id = s.project_id;
  delete from inspection_events where project_id = s.project_id;
  delete from work_packages where project_id = s.project_id;
  delete from world_model_events where project_id = s.project_id;
  delete from project_members where project_id = s.project_id;
  delete from projects where id = s.project_id;
  delete from vessels where id = s.vessel_id;
  delete from demo_sessions where user_id = p_user_id;
end;
$function$;

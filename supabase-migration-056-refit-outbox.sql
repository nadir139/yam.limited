-- Migration 056: the refit writes made on board can wait for signal.
--
-- Offline mode (migration 038) covered the crew's logbook. The audit of
-- 19 Dec 2026 (YAM-KNOWLEDGE §68) found every refit write failing without
-- signal, and an engine room or a bilge at a yard has none. The three writes
-- made walking the boat now go through the device's outbox:
--
--   action_raise_defect               raising an NCR
--   action_update_defect_status       moving or closing one
--   action_record_inspection_result   recording an inspection's result
--
-- A kept write can reach the server twice: the request went through but its
-- answer was lost, so the phone sends it again. Each of the three now takes
-- p_client_id, the id the device gave the write. The first call does the
-- work and keeps its answer in client_writes; a repeat returns that answer
-- and does nothing, so one NCR found is one NCR, one closure is one event and
-- one thread message. The table is generic: any Action can use it the same
-- way (client_write_replay at the top, client_write_record at the end).
--
-- action_raise_defect also takes p_discovered_date, so an NCR written in the
-- bilge on Monday and sent on Tuesday says Monday. Inspection results already
-- carry p_actual_date and closures p_closed_date.
--
-- A write that no longer fits when it arrives (the NCR was closed by someone
-- else meanwhile) is refused as before; the device keeps it with the reason
-- until the person fixes or discards it.
--
-- A function cannot gain a parameter in place and this project's SQL tooling
-- does not run DROP (see 038). New functions are executable by PUBLIC and
-- anon by default; each Action here is revoked from both, as the others are.
-- Each old function is renamed to a *_core
-- function, which keeps the logic unchanged, loses its execute right, and is
-- called only by the new Action of the same name.
--
-- Applied to project xgpdfefxarllgykjbppn as refit_outbox, then
-- refit_outbox_grants (the revokes from anon beside each grant).

-- ─── The record of writes already done, by the device's id ───────────────────

create table if not exists public.client_writes (
  client_id uuid primary key,
  action text not null,
  actor_id uuid,
  project_id uuid,
  result json not null,
  created_at timestamptz not null default now()
);

comment on table public.client_writes is
  'Answers of Actions called with a device write id (offline outbox, migration 056). A repeated id returns the kept answer instead of doing the work again. Read and written only by the Actions.';

alter table public.client_writes enable row level security;
revoke all on public.client_writes from public, anon, authenticated;

-- The kept answer for this write id, or null when it is new. Holds a lock on
-- the id until the transaction ends, so two copies of one write arriving at
-- once run one after the other and the second sees the first's answer.
create or replace function public.client_write_replay(p_client_id uuid, p_action text)
returns json
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_row client_writes;
begin
  if p_client_id is null then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('client_write:' || p_client_id::text, 0));
  select * into v_row from client_writes where client_id = p_client_id;
  if not found then
    return null;
  end if;
  -- An id is random per write; one reused for another Action or by another
  -- person is a bug or a forgery, never a resend.
  if v_row.action <> p_action or v_row.actor_id is distinct from current_actor_id() then
    raise exception 'This write id was already used for something else' using errcode = 'P0001';
  end if;
  return v_row.result;
end;
$$;

create or replace function public.client_write_record(p_client_id uuid, p_action text, p_project_id uuid, p_result json)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if p_client_id is null then
    return;
  end if;
  insert into client_writes (client_id, action, actor_id, project_id, result)
  values (p_client_id, p_action, current_actor_id(), p_project_id, p_result);
end;
$$;

revoke execute on function public.client_write_replay(uuid, text) from public, anon, authenticated;
revoke execute on function public.client_write_record(uuid, text, uuid, json) from public, anon, authenticated;

-- ─── Raise an NCR ────────────────────────────────────────────────────────────

alter function public.action_raise_defect(text, text, text, text, text, text, boolean, text, numeric, integer, uuid, uuid, uuid)
  rename to raise_defect_core;
revoke execute on function public.raise_defect_core(text, text, text, text, text, text, boolean, text, numeric, integer, uuid, uuid, uuid)
  from public, anon, authenticated;

create or replace function public.action_raise_defect(
  p_title text,
  p_description text,
  p_location_on_vessel text,
  p_severity text,
  p_root_cause text,
  p_disposition text,
  p_is_class_defect boolean default false,
  p_class_item_ref text default null,
  p_cost_impact numeric default null,
  p_schedule_impact_days integer default null,
  p_work_package_id uuid default null,
  p_inspection_event_id uuid default null,
  p_project_id uuid default null,
  p_client_id uuid default null,
  p_discovered_date date default null
)
returns json
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_kept json := client_write_replay(p_client_id, 'action_raise_defect');
  v_result json;
  v_defect defect_records;
begin
  if v_kept is not null then
    return v_kept;
  end if;
  -- One day of slack: the device's date can be ahead of the server's (UTC).
  if p_discovered_date is not null and p_discovered_date > current_date + 1 then
    raise exception 'The date found cannot be in the future' using errcode = 'P0001';
  end if;

  v_result := raise_defect_core(
    p_title, p_description, p_location_on_vessel, p_severity, p_root_cause,
    p_disposition, p_is_class_defect, p_class_item_ref, p_cost_impact,
    p_schedule_impact_days, p_work_package_id, p_inspection_event_id, p_project_id
  );

  if p_discovered_date is not null and p_discovered_date <> current_date then
    update defect_records
       set discovered_date = p_discovered_date
     where id = (v_result -> 'defect' ->> 'id')::uuid
    returning * into v_defect;
    v_result := json_build_object(
      'defect', row_to_json(v_defect),
      'change_order', v_result -> 'change_order',
      'approval', v_result -> 'approval'
    );
  end if;

  perform client_write_record(p_client_id, 'action_raise_defect',
                              (v_result -> 'defect' ->> 'project_id')::uuid, v_result);
  return v_result;
end;
$$;

revoke execute on function public.action_raise_defect(text, text, text, text, text, text, boolean, text, numeric, integer, uuid, uuid, uuid, uuid, date)
  from public, anon;
grant execute on function public.action_raise_defect(text, text, text, text, text, text, boolean, text, numeric, integer, uuid, uuid, uuid, uuid, date)
  to authenticated;

-- ─── Move or close an NCR ────────────────────────────────────────────────────

alter function public.action_update_defect_status(uuid, text, date, text)
  rename to update_defect_status_core;
revoke execute on function public.update_defect_status_core(uuid, text, date, text)
  from public, anon, authenticated;

create or replace function public.action_update_defect_status(
  p_defect_id uuid,
  p_status text,
  p_closed_date date default null,
  p_notes text default null,
  p_client_id uuid default null
)
returns json
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_kept json := client_write_replay(p_client_id, 'action_update_defect_status');
  v_result json;
begin
  if v_kept is not null then
    return v_kept;
  end if;
  v_result := update_defect_status_core(p_defect_id, p_status, p_closed_date, p_notes);
  perform client_write_record(p_client_id, 'action_update_defect_status',
                              (v_result ->> 'project_id')::uuid, v_result);
  return v_result;
end;
$$;

revoke execute on function public.action_update_defect_status(uuid, text, date, text, uuid) from public, anon;
grant execute on function public.action_update_defect_status(uuid, text, date, text, uuid) to authenticated;

-- ─── Record an inspection's result ───────────────────────────────────────────

alter function public.action_record_inspection_result(uuid, text, text, date)
  rename to record_inspection_result_core;
revoke execute on function public.record_inspection_result_core(uuid, text, text, date)
  from public, anon, authenticated;

create or replace function public.action_record_inspection_result(
  p_inspection_id uuid,
  p_result text,
  p_notes text default null,
  p_actual_date date default null,
  p_client_id uuid default null
)
returns json
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_kept json := client_write_replay(p_client_id, 'action_record_inspection_result');
  v_result json;
begin
  if v_kept is not null then
    return v_kept;
  end if;
  v_result := record_inspection_result_core(p_inspection_id, p_result, p_notes, p_actual_date);
  perform client_write_record(p_client_id, 'action_record_inspection_result',
                              (v_result ->> 'project_id')::uuid, v_result);
  return v_result;
end;
$$;

revoke execute on function public.action_record_inspection_result(uuid, text, text, date, uuid) from public, anon;
grant execute on function public.action_record_inspection_result(uuid, text, text, date, uuid) to authenticated;

-- ─── The manifest: the agent may pass a discovered date too ──────────────────

update ontology_actions
   set parameters = parameters || '[{"name":"p_discovered_date","type":"date","required":false}]'::jsonb
 where key = 'action_raise_defect'
   and not parameters @> '[{"name":"p_discovered_date"}]'::jsonb;

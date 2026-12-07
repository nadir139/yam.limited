-- Migration 050: the agent watches for late parts and new revisions, and
-- brings a fix (ROADMAP, Dec 2026; YAM-KNOWLEDGE §61).
--
-- 1. part_orders: a part ordered for this project -- who supplies it, when it
--    is expected, which work package needs it, when it arrived. The agent
--    compares the expected date with the forecast start of that package.
-- 2. Document revisions: a new file for an existing document becomes Rev.N+1;
--    the old row is SUPERSEDED and kept. (doc_number + revision is unique now,
--    not doc_number alone.)
-- 3. agent_notes.proposals: a note can carry fixes a person applies (an
--    Action with its parameters, already simulated) or a link to open.
-- 4. The agent-watch trigger also fires on PART_ORDERED, PART_ORDER_UPDATED
--    and DOCUMENT_REVISED.
--
-- Applied to project xgpdfefxarllgykjbppn as watch_parts_and_revisions.

-- 1. Part orders --------------------------------------------------------------

create table if not exists public.part_orders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  part_id uuid not null references public.parts(id),
  -- The work that cannot start without it. Optional: a spare has none.
  work_package_id uuid references public.work_packages(id),
  supplier text,
  reference text,
  ordered_on date,
  expected_on date,
  received_on date,
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid,
  created_by_name text,
  updated_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by_name text,
  cancelled_reason text
);

create index if not exists part_orders_project_idx on public.part_orders (project_id);
create index if not exists part_orders_part_idx on public.part_orders (part_id);
create index if not exists part_orders_wp_idx on public.part_orders (work_package_id);

alter table public.part_orders enable row level security;
drop policy if exists part_orders_read on public.part_orders;
create policy part_orders_read on public.part_orders
  for select using (is_project_member(project_id));
revoke all on public.part_orders from anon, authenticated;
grant select on public.part_orders to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and tablename = 'part_orders') then
    alter publication supabase_realtime add table public.part_orders;
  end if;
end $$;

create or replace function public.action_record_part_order(
  p_part_id uuid,
  p_work_package_id uuid default null,
  p_supplier text default null,
  p_reference text default null,
  p_ordered_on date default null,
  p_expected_on date default null,
  p_notes text default null,
  p_project_id uuid default null
)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_project_id uuid := resolve_project(p_project_id);
  v_actor_id uuid := current_actor_id();
  v_actor_name text := current_actor_name();
  v_part parts;
  v_wp work_packages;
  v_order part_orders;
begin
  perform require_permission('action_record_part_order', v_project_id);

  select * into v_part from parts where id = p_part_id;
  if not found or not part_is_on_project(v_part, v_project_id) then
    raise exception 'No part with that id on this project' using errcode = 'P0001';
  end if;
  if v_part.removed_at is not null then
    raise exception '"%" was removed; order a current part', v_part.name using errcode = 'P0001';
  end if;
  if p_work_package_id is not null then
    select * into v_wp from work_packages where id = p_work_package_id and project_id = v_project_id;
    if not found then
      raise exception 'No work package with that id on this project' using errcode = 'P0001';
    end if;
  end if;
  if p_ordered_on is not null and p_expected_on is not null and p_expected_on < p_ordered_on then
    raise exception 'It cannot be expected before it was ordered' using errcode = 'P0001';
  end if;

  insert into part_orders (
    project_id, part_id, work_package_id, supplier, reference,
    ordered_on, expected_on, notes, created_by, created_by_name
  ) values (
    v_project_id, p_part_id, p_work_package_id, clean_text(p_supplier), clean_text(p_reference),
    coalesce(p_ordered_on, current_date), p_expected_on, clean_text(p_notes), v_actor_id, v_actor_name
  )
  returning * into v_order;

  insert into world_model_events (
    project_id, event_type, object_type, object_id,
    before_state, after_state, triggered_by, triggered_by_name
  ) values (
    v_project_id, 'PART_ORDERED', 'PART', p_part_id,
    null,
    jsonb_build_object(
      'order_id', v_order.id, 'part', v_part.name, 'supplier', v_order.supplier,
      'reference', v_order.reference, 'ordered_on', v_order.ordered_on,
      'expected_on', v_order.expected_on, 'work_package_id', v_order.work_package_id,
      'wp_number', v_wp.wp_number
    ),
    v_actor_id, v_actor_name
  );

  return json_build_object('order', row_to_json(v_order));
end;
$$;

-- Null leaves a field as it is. p_cancel needs a reason.
create or replace function public.action_update_part_order(
  p_order_id uuid,
  p_expected_on date default null,
  p_received_on date default null,
  p_supplier text default null,
  p_reference text default null,
  p_reason text default null,
  p_cancel boolean default false
)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor_id uuid := current_actor_id();
  v_actor_name text := current_actor_name();
  v_before part_orders;
  v_after part_orders;
  v_part_name text;
  v_event text;
begin
  select * into v_before from part_orders where id = p_order_id for update;
  if not found then
    raise exception 'No part order with that id' using errcode = 'P0001';
  end if;
  perform require_permission('action_update_part_order', v_before.project_id);
  if v_before.cancelled_at is not null then
    raise exception 'That order was cancelled' using errcode = 'P0001';
  end if;

  if coalesce(p_cancel, false) then
    if clean_text(p_reason) is null then
      raise exception 'Say why the order is cancelled' using errcode = 'P0001';
    end if;
    update part_orders
       set cancelled_at = now(), cancelled_by_name = v_actor_name,
           cancelled_reason = clean_text(p_reason), updated_at = now()
     where id = p_order_id
    returning * into v_after;
    v_event := 'PART_ORDER_CANCELLED';
  else
    if p_received_on is not null and p_received_on > current_date then
      raise exception 'It cannot be received in the future' using errcode = 'P0001';
    end if;
    update part_orders
       set expected_on = coalesce(p_expected_on, expected_on),
           received_on = coalesce(p_received_on, received_on),
           supplier = coalesce(clean_text(p_supplier), supplier),
           reference = coalesce(clean_text(p_reference), reference),
           updated_at = now()
     where id = p_order_id
    returning * into v_after;
    if v_after is not distinct from v_before then
      return json_build_object('order', row_to_json(v_after), 'unchanged', true);
    end if;
    v_event := case when v_after.received_on is not null and v_before.received_on is null
                    then 'PART_RECEIVED' else 'PART_ORDER_UPDATED' end;
  end if;

  select name into v_part_name from parts where id = v_after.part_id;

  insert into world_model_events (
    project_id, event_type, object_type, object_id,
    before_state, after_state, triggered_by, triggered_by_name
  ) values (
    v_after.project_id, v_event, 'PART', v_after.part_id,
    jsonb_build_object('order_id', v_before.id, 'expected_on', v_before.expected_on,
                       'received_on', v_before.received_on, 'supplier', v_before.supplier),
    jsonb_build_object('order_id', v_after.id, 'part', v_part_name, 'expected_on', v_after.expected_on,
                       'received_on', v_after.received_on, 'supplier', v_after.supplier,
                       'work_package_id', v_after.work_package_id, 'reason', clean_text(p_reason),
                       'cancelled', v_after.cancelled_at is not null),
    v_actor_id, v_actor_name
  );

  return json_build_object('order', row_to_json(v_after), 'unchanged', false);
end;
$$;

revoke all on function public.action_record_part_order(uuid, uuid, text, text, date, date, text, uuid) from public, anon;
grant execute on function public.action_record_part_order(uuid, uuid, text, text, date, date, text, uuid) to authenticated, service_role;
revoke all on function public.action_update_part_order(uuid, date, date, text, text, text, boolean) from public, anon;
grant execute on function public.action_update_part_order(uuid, date, date, text, text, text, boolean) to authenticated, service_role;

-- 2. Document revisions --------------------------------------------------------

alter table public.documents add column if not exists supersedes_id uuid references public.documents(id);
alter table public.documents drop constraint if exists documents_project_id_doc_number_key;
alter table public.documents drop constraint if exists documents_doc_number_revision_key;
alter table public.documents add constraint documents_doc_number_revision_key
  unique (project_id, doc_number, revision);
-- One current (not superseded) row per document number.
create unique index if not exists documents_one_current
  on public.documents (project_id, doc_number) where status <> 'SUPERSEDED';

create or replace function public.action_register_document_revision(
  p_document_id uuid,
  p_storage_path text default null,
  p_file_url text default null,
  p_file_size integer default null,
  p_mime_type text default null,
  p_note text default null,
  p_revision text default null
)
returns json
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_actor_id uuid := current_actor_id();
  v_actor_name text := current_actor_name();
  v_old documents;
  v_new documents;
  v_revision text;
begin
  select * into v_old from documents where id = p_document_id for update;
  if not found then
    raise exception 'No document with that id' using errcode = 'P0001';
  end if;
  perform require_permission('action_register_document_revision', v_old.project_id);
  if v_old.status = 'SUPERSEDED' then
    raise exception '% % is already superseded; revise the current revision', v_old.doc_number, v_old.revision
      using errcode = 'P0001';
  end if;
  if nullif(trim(coalesce(p_storage_path, '')), '') is null
     and nullif(trim(coalesce(p_file_url, '')), '') is null then
    raise exception 'A revision needs a file or a link' using errcode = 'P0001';
  end if;
  if p_storage_path is not null and p_storage_path not like v_old.project_id::text || '/%' then
    raise exception 'That file is not in this project''s folder' using errcode = 'P0001';
  end if;
  if p_file_url like '%/storage/v1/object/sign/%' then
    raise exception 'Register an uploaded file by its path, not a signed link' using errcode = 'P0001';
  end if;

  v_revision := coalesce(
    clean_text(p_revision),
    'Rev.' || (coalesce((substring(v_old.revision from '(\d+)\s*$'))::int, 0) + 1)::text
  );
  if exists (select 1 from documents where project_id = v_old.project_id
                and doc_number = v_old.doc_number and revision = v_revision) then
    raise exception '% already has a %', v_old.doc_number, v_revision using errcode = 'P0001';
  end if;

  update documents set status = 'SUPERSEDED' where id = v_old.id;

  insert into documents (
    project_id, doc_number, title, doc_type, revision, status,
    file_url, storage_path, file_size, mime_type, uploaded_by, uploaded_date,
    linked_object_type, linked_object_id, is_class_document, supersedes_id
  ) values (
    v_old.project_id, v_old.doc_number, v_old.title, v_old.doc_type, v_revision, 'APPROVED'::document_status,
    nullif(trim(coalesce(p_file_url, '')), ''), p_storage_path, p_file_size, p_mime_type,
    v_actor_name, current_date,
    v_old.linked_object_type, v_old.linked_object_id, v_old.is_class_document, v_old.id
  )
  returning * into v_new;

  insert into world_model_events (
    project_id, event_type, object_type, object_id,
    before_state, after_state, triggered_by, triggered_by_name
  ) values (
    v_new.project_id, 'DOCUMENT_REVISED', 'DOCUMENT', v_new.id,
    jsonb_build_object('document_id', v_old.id, 'revision', v_old.revision),
    jsonb_build_object(
      'doc_number', v_new.doc_number, 'title', v_new.title, 'revision', v_new.revision,
      'supersedes_id', v_old.id, 'note', clean_text(p_note),
      'linked_object_type', v_new.linked_object_type, 'linked_object_id', v_new.linked_object_id
    ),
    v_actor_id, v_actor_name
  );

  return json_build_object('document', row_to_json(v_new), 'superseded', row_to_json(v_old));
end;
$function$;

revoke all on function public.action_register_document_revision(uuid, text, text, integer, text, text, text) from public, anon;
grant execute on function public.action_register_document_revision(uuid, text, text, integer, text, text, text) to authenticated, service_role;

-- Permissions: orders like parts; revisions like registering a document.
insert into action_permissions (action_key, role)
select k, r::user_role
  from unnest(array['action_record_part_order', 'action_update_part_order']) as k,
       unnest(array['OWNERS_REP', 'OWNER', 'CAPTAIN', 'YARD_PM', 'NAVAL_ARCHITECT']) as r
on conflict do nothing;
insert into action_permissions (action_key, role)
select 'action_register_document_revision', role
  from action_permissions where action_key = 'action_register_document'
on conflict do nothing;

-- The registry (what the agent can call).
insert into ontology_actions (key, label, description, target_type, parameters, cascades, is_agent_usable)
values
(
  'action_record_part_order',
  'Record a part order',
  'Records that a part was ordered for this project: supplier, order reference, when it was ordered and when it is expected, and the work package that needs it (p_work_package_id). The agent compares the expected date with that package''s forecast start and warns when the part will arrive after the work should begin. Record the part first with action_create_part.',
  'PART',
  jsonb_build_array(
    jsonb_build_object('name', 'p_project_id', 'type', 'uuid'),
    jsonb_build_object('name', 'p_part_id', 'type', 'uuid', 'required', true),
    jsonb_build_object('name', 'p_work_package_id', 'type', 'uuid'),
    jsonb_build_object('name', 'p_supplier', 'type', 'text'),
    jsonb_build_object('name', 'p_reference', 'type', 'text'),
    jsonb_build_object('name', 'p_ordered_on', 'type', 'date'),
    jsonb_build_object('name', 'p_expected_on', 'type', 'date'),
    jsonb_build_object('name', 'p_notes', 'type', 'text')
  ),
  '{}', true
),
(
  'action_update_part_order',
  'Update a part order',
  'Moves a part order''s expected date, records that it arrived (p_received_on, not in the future), corrects the supplier or reference, or cancels it (p_cancel with p_reason). Leave a parameter out to keep its value.',
  'PART',
  jsonb_build_array(
    jsonb_build_object('name', 'p_order_id', 'type', 'uuid', 'required', true),
    jsonb_build_object('name', 'p_expected_on', 'type', 'date'),
    jsonb_build_object('name', 'p_received_on', 'type', 'date'),
    jsonb_build_object('name', 'p_supplier', 'type', 'text'),
    jsonb_build_object('name', 'p_reference', 'type', 'text'),
    jsonb_build_object('name', 'p_reason', 'type', 'text'),
    jsonb_build_object('name', 'p_cancel', 'type', 'boolean')
  ),
  '{}', true
),
(
  'action_register_document_revision',
  'Register a new revision of a document',
  'Files a new revision of an existing document (same number, Rev.N+1 unless p_revision is given); the previous revision is kept and marked SUPERSEDED. Give the uploaded file''s p_storage_path or an external p_file_url, and a short p_note on what changed. The agent then lists what the old revision was linked to, so people can check it.',
  'DOCUMENT',
  jsonb_build_array(
    jsonb_build_object('name', 'p_document_id', 'type', 'uuid', 'required', true),
    jsonb_build_object('name', 'p_storage_path', 'type', 'text'),
    jsonb_build_object('name', 'p_file_url', 'type', 'text'),
    jsonb_build_object('name', 'p_file_size', 'type', 'integer'),
    jsonb_build_object('name', 'p_mime_type', 'type', 'text'),
    jsonb_build_object('name', 'p_note', 'type', 'text'),
    jsonb_build_object('name', 'p_revision', 'type', 'text')
  ),
  '{}', true
)
on conflict (key) do update set
  label = excluded.label, description = excluded.description, target_type = excluded.target_type,
  parameters = excluded.parameters, cascades = excluded.cascades, is_agent_usable = excluded.is_agent_usable;

-- 3. Proposals on agent notes ----------------------------------------------------
--
-- [{ kind: 'action', action, params, label, effect } | { kind: 'link', href, label }]
-- Written by agent-watch only (service role). The app offers only a short
-- allow-list of Actions, and the Action itself checks permission when run.
alter table public.agent_notes add column if not exists proposals jsonb not null default '[]'::jsonb;

-- 4. The trigger --------------------------------------------------------------------

create or replace function public.agent_watch_on_event()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if coalesce(current_setting('yam.demo_seed', true), '') = 'on' then
    return new;
  end if;
  if new.cascade_from_event_id is null and (
       new.event_type in ('DEFECT_CREATED', 'DEFECT_RAISED', 'CHANGE_ORDER_CREATED', 'APPROVAL_REQUESTED', 'DEFECT_IMPACT_AMENDED',
                          'DOCUMENT_REVISED')
    or (new.event_type = 'INSPECTION_COMPLETED' and coalesce(new.after_state ->> 'result', '?') <> 'PASS')
    or (new.event_type = 'WORK_PACKAGE_STATUS_CHANGED' and new.after_state ->> 'status' = 'ON_HOLD')
    -- Part orders only when there is a date to check against the plan; the
    -- function decides whether it is late before it calls Claude.
    or (new.event_type = 'PART_ORDERED' and new.after_state ->> 'expected_on' is not null
        and new.after_state ->> 'work_package_id' is not null)
    or (new.event_type = 'PART_ORDER_UPDATED'
        and (new.after_state ->> 'expected_on') is distinct from (new.before_state ->> 'expected_on'))
  ) then
    perform public.agent_watch_call(jsonb_build_object('mode', 'event', 'event_id', new.id));
  end if;
  return new;
exception when others then
  raise warning 'agent_watch_on_event: %', sqlerrm;
  return new;
end;
$function$;

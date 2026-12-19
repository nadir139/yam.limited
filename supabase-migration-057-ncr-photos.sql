-- Migration 057: photos on an NCR, taken without signal.
--
-- An NCR is a claim about the boat; the photo is the evidence a surveyor,
-- an owner or a yard argues from. Until now an NCR could not carry one.
-- This adds them, made to work where the finding is made: in a bilge or an
-- engine room, often with no signal (the refit outbox, migration 056).
--
-- The file goes to the existing project-documents bucket, under
-- <project_id>/ncr-photos/<photo client id>.<ext>. Its policies already let
-- a project member upload into their project's folder and read it back
-- (migration 023), so no Storage policy changes (those go through the
-- dashboard). The bucket has no update or delete policy: a photo, once
-- uploaded, stays.
--
-- action_attach_defect_photo records the uploaded file against the NCR.
-- It names the NCR by id, or, for an NCR raised on the device and not yet
-- sent, by that NCR's client id: the server finds the NCR its own earlier
-- answer created (client_writes), so photos kept behind an NCR in the
-- outbox land on it when both are sent, in order. Same client-id rule as
-- 056: a resend records nothing twice.
--
-- action_remove_defect_photo takes a photo off the NCR with a reason (the
-- wrong photo, a person in frame). The row and the file are kept, marked
-- removed; the event says who and why. Allowed to whoever added it and to
-- the roles that may move an NCR's status.
--
-- Applied to project xgpdfefxarllgykjbppn as ncr_photos.

create table if not exists public.defect_photos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  defect_id uuid not null references public.defect_records(id) on delete cascade,
  storage_path text not null unique,
  caption text,
  taken_at timestamptz,
  mime_type text,
  file_size integer,
  added_by uuid,
  added_by_name text,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by_name text,
  removed_reason text
);

create index if not exists defect_photos_defect_idx on public.defect_photos (defect_id) where removed_at is null;
create index if not exists defect_photos_project_idx on public.defect_photos (project_id);

comment on table public.defect_photos is
  'Photos on an NCR (migration 057). Files in project-documents/<project>/ncr-photos/. Written only by action_attach_defect_photo and action_remove_defect_photo.';

alter table public.defect_photos enable row level security;
create policy defect_photos_read on public.defect_photos
  for select to authenticated using (is_project_member(project_id));
revoke all on public.defect_photos from public, anon, authenticated;
grant select on public.defect_photos to authenticated;

-- ─── Attach ──────────────────────────────────────────────────────────────────

create or replace function public.action_attach_defect_photo(
  p_storage_path text,
  p_defect_id uuid default null,
  p_defect_client_id uuid default null,
  p_caption text default null,
  p_taken_at timestamptz default null,
  p_client_id uuid default null
)
returns json
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_kept json := client_write_replay(p_client_id, 'action_attach_defect_photo');
  v_defect_id uuid := p_defect_id;
  v_defect defect_records;
  v_object storage.objects;
  v_photo defect_photos;
  v_result json;
begin
  if v_kept is not null then
    return v_kept;
  end if;

  -- An NCR raised on this device and sent just before: its id is in the
  -- answer the server kept for it.
  if v_defect_id is null and p_defect_client_id is not null then
    select (result -> 'defect' ->> 'id')::uuid into v_defect_id
      from client_writes
     where client_id = p_defect_client_id
       and action = 'action_raise_defect'
       and actor_id = current_actor_id();
    if v_defect_id is null then
      raise exception 'The NCR this photo belongs to has not reached the server yet' using errcode = 'P0001';
    end if;
  end if;
  if v_defect_id is null then
    raise exception 'Say which NCR the photo is for' using errcode = 'P0001';
  end if;

  select * into v_defect from defect_records where id = v_defect_id;
  if not found then
    raise exception 'NCR not found' using errcode = 'P0001';
  end if;
  perform require_permission('action_attach_defect_photo', v_defect.project_id);

  -- The file must be in this project's photo folder and already uploaded.
  if p_storage_path is null
     or p_storage_path !~ '^[0-9a-f-]{36}/ncr-photos/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$'
     or split_part(p_storage_path, '/', 1) <> v_defect.project_id::text then
    raise exception 'That file is not in this project''s photo folder' using errcode = 'P0001';
  end if;
  select * into v_object from storage.objects
   where bucket_id = 'project-documents' and name = p_storage_path;
  if not found then
    raise exception 'The photo has not finished uploading' using errcode = 'P0001';
  end if;
  if coalesce(v_object.metadata ->> 'mimetype', '') not like 'image/%' then
    raise exception 'Only photos can be attached to an NCR' using errcode = 'P0001';
  end if;
  if p_taken_at is not null and p_taken_at > now() + interval '1 day' then
    raise exception 'The time taken cannot be in the future' using errcode = 'P0001';
  end if;

  insert into defect_photos (project_id, defect_id, storage_path, caption, taken_at,
                             mime_type, file_size, added_by, added_by_name)
  values (v_defect.project_id, v_defect.id, p_storage_path,
          nullif(trim(coalesce(p_caption, '')), ''), p_taken_at,
          v_object.metadata ->> 'mimetype', (v_object.metadata ->> 'size')::int,
          current_actor_id(), current_actor_name())
  returning * into v_photo;

  insert into world_model_events (
    project_id, event_type, object_type, object_id,
    before_state, after_state, triggered_by, triggered_by_name
  ) values (
    v_defect.project_id, 'DEFECT_PHOTO_ADDED', 'DEFECT_RECORD', v_defect.id,
    null,
    jsonb_build_object('ncr_number', v_defect.ncr_number, 'photo_id', v_photo.id,
                       'caption', v_photo.caption, 'taken_at', v_photo.taken_at),
    current_actor_id(), current_actor_name()
  );

  v_result := json_build_object('photo', row_to_json(v_photo));
  perform client_write_record(p_client_id, 'action_attach_defect_photo', v_defect.project_id, v_result);
  return v_result;
end;
$$;

revoke execute on function public.action_attach_defect_photo(text, uuid, uuid, text, timestamptz, uuid) from public, anon;
grant execute on function public.action_attach_defect_photo(text, uuid, uuid, text, timestamptz, uuid) to authenticated;

-- ─── Remove ──────────────────────────────────────────────────────────────────

create or replace function public.action_remove_defect_photo(p_photo_id uuid, p_reason text)
returns json
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_photo defect_photos;
  v_defect defect_records;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  select * into v_photo from defect_photos where id = p_photo_id;
  if not found then
    raise exception 'Photo not found' using errcode = 'P0001';
  end if;
  if v_photo.removed_at is not null then
    raise exception 'That photo was already removed' using errcode = 'P0001';
  end if;
  if v_reason is null then
    raise exception 'Say why the photo is being removed' using errcode = 'P0001';
  end if;
  -- Whoever added it may take it off; otherwise the roles that move an NCR.
  if v_photo.added_by is distinct from current_actor_id() then
    perform require_permission('action_update_defect_status', v_photo.project_id);
  else
    perform require_permission('action_attach_defect_photo', v_photo.project_id);
  end if;

  update defect_photos
     set removed_at = now(), removed_by_name = current_actor_name(), removed_reason = v_reason
   where id = p_photo_id
  returning * into v_photo;

  select * into v_defect from defect_records where id = v_photo.defect_id;
  insert into world_model_events (
    project_id, event_type, object_type, object_id,
    before_state, after_state, triggered_by, triggered_by_name
  ) values (
    v_photo.project_id, 'DEFECT_PHOTO_REMOVED', 'DEFECT_RECORD', v_photo.defect_id,
    jsonb_build_object('photo_id', v_photo.id, 'caption', v_photo.caption),
    jsonb_build_object('ncr_number', v_defect.ncr_number, 'reason', v_reason),
    current_actor_id(), current_actor_name()
  );

  return json_build_object('photo', row_to_json(v_photo));
end;
$$;

revoke execute on function public.action_remove_defect_photo(uuid, text) from public, anon;
grant execute on function public.action_remove_defect_photo(uuid, text) to authenticated;

-- ─── Who may, and the manifest ───────────────────────────────────────────────

-- Attaching evidence is gated like reporting the problem: everyone who may
-- raise an NCR may photograph one.
insert into action_permissions (action_key, role)
select 'action_attach_defect_photo', role from action_permissions where action_key = 'action_raise_defect'
on conflict do nothing;

insert into ontology_actions (key, label, description, target_type, parameters, cascades, is_agent_usable)
values
  ('action_attach_defect_photo', 'Add photo to NCR',
   'Records an uploaded photo as evidence on an NCR. The NCR is named by id, or by the client id of an NCR raised on the same device and sent just before.',
   'DEFECT_RECORD',
   '[{"name":"p_storage_path","type":"text","required":true},{"name":"p_defect_id","type":"uuid","required":false},{"name":"p_defect_client_id","type":"uuid","required":false},{"name":"p_caption","type":"text","required":false},{"name":"p_taken_at","type":"timestamptz","required":false}]'::jsonb,
   '{}'::text[], false),
  ('action_remove_defect_photo', 'Remove photo from NCR',
   'Takes a photo off an NCR with a reason. The file and the record are kept, marked removed.',
   'DEFECT_RECORD',
   '[{"name":"p_photo_id","type":"uuid","required":true},{"name":"p_reason","type":"text","required":true}]'::jsonb,
   '{}'::text[], false)
on conflict (key) do nothing;

-- 052: the demo boat gets the keel drawing the home page shows (Dec 2026).
--
-- The home page's demonstration clicks the keel bolts of S/Y Tessera and opens
-- their drawing, DWG-104 rev D, with the bolts marked. The live demo had no
-- documents at all, so a visitor could not do the same. Every new sandbox now
-- gets:
--
--   * DWG-104 rev C (superseded, no file) and rev D (approved), rev D
--     superseding rev C. Rev D's file is a static PDF served by the site,
--     /demo-files/DWG-104-keel-attachment-revD.pdf, drawn by
--     scripts/make-demo-drawing.py: one fictional file shared by every
--     sandbox, so nothing is copied into Storage per visitor and no Storage
--     policy changes (which SQL cannot make; see migration 023). It goes in
--     documents.file_url, which the app opens as it is (migration 048).
--   * part_references for the keel bolts and the keel, page 1, with the boxes
--     the script printed, so each part opens the drawing on itself.
--
-- It also corrects NCR-2026-001's location from frame 18 to frame 17: the
-- drawing has one bolt per floor from FR 14, so bolt #4 is at FR 17.
--
-- demo_purge (migration 049) already deletes part_references and then
-- documents by project, so sandboxes are still cleaned up completely.
--
-- Like 051, this patches the live definition rather than restating 28 KB of
-- seed. It refuses to run unless each anchor occurs exactly once and the
-- drawing is not there already. Tested in a rolled-back transaction: a new
-- sandbox has 2 documents (D supersedes C, D has the file), 2 part references,
-- the NCR at frame 17, and 12 work packages, 5 NCRs and 11 parts as before;
-- demo_purge leaves none of it behind.
--
-- Applied to project xgpdfefxarllgykjbppn as demo_keel_drawing.

do $patch$
declare
  def text := pg_get_functiondef('public.demo_create_sandbox(uuid,text)'::regprocedure);
  anchor constant text := 'insert into demo_sessions (user_id, email, project_id, vessel_id)';
  old_frame constant text := '''Keel sump, frame 18''';
  new_frame constant text := '''Keel sump, frame 17''';
  block constant text := $blk$-- The keel drawing (migration 052): DWG-104, rev D superseding rev C. Rev D's
  -- file is a static PDF of the site, shared by every sandbox.
  declare
    v_dwg_c uuid := gen_random_uuid();
    v_dwg_d uuid := gen_random_uuid();
  begin
    insert into documents (id, project_id, doc_number, title, doc_type, revision, status,
                           file_url, file_size, mime_type, uploaded_by, uploaded_date,
                           is_class_document, supersedes_id)
    values
      (v_dwg_c, v_project, 'DWG-104', 'Keel attachment: bolts and backing plates', 'DRAWING', 'C', 'SUPERSEDED',
       null, null, null, 'Tom Hale', date '2019-01-18', false, null),
      (v_dwg_d, v_project, 'DWG-104', 'Keel attachment: bolts and backing plates', 'DRAWING', 'D', 'APPROVED',
       '/demo-files/DWG-104-keel-attachment-revD.pdf', 7340, 'application/pdf', 'Tom Hale', date '2025-03-03',
       false, v_dwg_c);

    insert into part_references (part_id, document_id, project_id, page, sheet, grid, bbox, note, created_by_name)
    values
      (pt_bolts, v_dwg_d, v_project, 1, '1/1', 'B2-C5', array[0.1452, 0.2121, 0.6452, 0.4983],
       'Section A-A: the nine bolts, FR 14-22', 'Tom Hale'),
      (pt_keel, v_dwg_d, v_project, 1, '1/1', 'C2-C5', array[0.1190, 0.3199, 0.6714, 0.5320],
       'Section A-A: keel flange and fin', 'Tom Hale');
  end;

  $blk$;
  n int;
begin
  if position('part_references (part_id' in def) > 0 then
    raise exception 'demo_create_sandbox: the keel drawing is already seeded; not patched';
  end if;
  n := (length(def) - length(replace(def, anchor, ''))) / length(anchor);
  if n <> 1 then
    raise exception 'demo_create_sandbox: expected the demo_sessions insert once, found % times; not patched', n;
  end if;
  n := (length(def) - length(replace(def, old_frame, ''))) / length(old_frame);
  if n <> 1 then
    raise exception 'demo_create_sandbox: expected the NCR frame literal once, found % times; not patched', n;
  end if;
  def := replace(def, old_frame, new_frame);
  def := replace(def, anchor, block || anchor);
  execute def;
end
$patch$;

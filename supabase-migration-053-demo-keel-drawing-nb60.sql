-- 053: DWG-104 redrawn for the NB-60 fin keel (Dec 2026).
--
-- The home page's boat is now the owner's NB-60 design, whose fin root is
-- short. DWG-104 rev D (public/demo-files, scripts/make-demo-drawing.py) is
-- redrawn to match: nine bolts on the centreline at 200 mm pitch through a
-- 1850 x 400 mm keel-head flange; bolts 1, 4 and 7 through the floors at
-- FR 16, 17 and 18, the rest through the keel bearer; scale 1:10. Bolt #4 is
-- still at FR 17, so NCR-2026-001 ("Keel sump, frame 17") is unchanged.
--
-- This migration:
--   * patches demo_create_sandbox (as 051 and 052 did) so new sandboxes get the
--     keel bolts at "frames 16-18", the new PDF's size, and the boxes and grid
--     references the script printed;
--   * updates the sandboxes that already exist (demo projects and vessels
--     only), so they match the PDF the site now serves.
--
-- It refuses to run unless each old literal occurs exactly once in the live
-- definition. Tested in a rolled-back transaction before it was applied.
--
-- Applied to project xgpdfefxarllgykjbppn as demo_keel_drawing_nb60.

do $patch$
declare
  def text := pg_get_functiondef('public.demo_create_sandbox(uuid,text)'::regprocedure);
  pairs constant text[][] := array[
    array['''Keel sump, frames 14-22''',
          '''Keel sump, frames 16-18'''],
    array['''/demo-files/DWG-104-keel-attachment-revD.pdf'', 7340,',
          '''/demo-files/DWG-104-keel-attachment-revD.pdf'', 7742,'],
    array['''B2-C5'', array[0.1452, 0.2121, 0.6452, 0.4983]',
          '''A2-C5'', array[0.1952, 0.1919, 0.6143, 0.4310]'],
    array['''Section A-A: the nine bolts, FR 14-22''',
          '''Section A-A: the nine bolts, FR 16-18, 200 mm pitch'''],
    array['''C2-C5'', array[0.1190, 0.3199, 0.6714, 0.5320]',
          '''B2-C6'', array[0.1667, 0.3199, 0.6310, 0.4680]'],
    array['''Section A-A: keel flange and fin''',
          '''Section A-A: keel-head flange and fin''']
  ];
  n int;
begin
  for i in 1 .. array_length(pairs, 1) loop
    n := (length(def) - length(replace(def, pairs[i][1], ''))) / length(pairs[i][1]);
    if n <> 1 then
      raise exception 'demo_create_sandbox: expected % once, found % times; not patched', pairs[i][1], n;
    end if;
    def := replace(def, pairs[i][1], pairs[i][2]);
  end loop;
  execute def;
end
$patch$;

-- Sandboxes that already exist: the same changes, on demo rows only.
update parts p
   set location = 'Keel sump, frames 16-18'
 where p.location = 'Keel sump, frames 14-22'
   and p.vessel_id in (select vessel_id from demo_sessions where vessel_id is not null);

update documents d
   set file_size = 7742
 where d.file_url = '/demo-files/DWG-104-keel-attachment-revD.pdf'
   and d.project_id in (select project_id from demo_sessions where project_id is not null);

update part_references r
   set grid = 'A2-C5',
       bbox = array[0.1952, 0.1919, 0.6143, 0.4310],
       note = 'Section A-A: the nine bolts, FR 16-18, 200 mm pitch'
 where r.note = 'Section A-A: the nine bolts, FR 14-22'
   and r.project_id in (select project_id from demo_sessions where project_id is not null);

update part_references r
   set grid = 'B2-C6',
       bbox = array[0.1667, 0.3199, 0.6310, 0.4680],
       note = 'Section A-A: keel-head flange and fin'
 where r.note = 'Section A-A: keel flange and fin'
   and r.project_id in (select project_id from demo_sessions where project_id is not null);

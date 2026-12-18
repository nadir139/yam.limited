-- 054: DWG-104 redrawn in detail (Dec 2026).
--
-- DWG-104 rev D (public/demo-files, scripts/make-demo-drawing.py) now shows
-- what a real keel sheet shows: a cast top plate (1750 x 390 x 80) with bosses,
-- nine M42 bolts tapped into it (bolt 1 on the centreline at FR 16, then four
-- pairs 130 mm either side of it at 350 mm pitch; 4/5 at FR 17, 8/9 at FR 18),
-- section A-A along the port bolt row, section B-B at FR 17, Detail C of the
-- bolt head, levels from the DWL, a parts table and a bolt schedule. Bolt #4
-- is still at FR 17 (port), so NCR-2026-001 ("Keel sump, frame 17") stands.
--
-- This migration:
--   * patches demo_create_sandbox (as 051-053 did) so new sandboxes get the
--     drawing's new title, the new PDF's size, and the boxes and grid
--     references the script printed;
--   * updates the sandboxes that already exist (demo projects only), so they
--     match the PDF the site now serves.
--
-- It refuses to run unless each old literal occurs as often as expected in
-- the live definition (the title twice: revs C and D). Tested in a rolled-back
-- transaction before it was applied.
--
-- Applied to project xgpdfefxarllgykjbppn as demo_keel_drawing_detail.

do $patch$
declare
  def text := pg_get_functiondef('public.demo_create_sandbox(uuid,text)'::regprocedure);
  -- old literal, new literal, expected occurrences
  pairs constant text[][] := array[
    array['''Keel attachment: bolts and backing plates''',
          '''Keel attachment: top plate, bolts and floors''', '2'],
    array['''/demo-files/DWG-104-keel-attachment-revD.pdf'', 7742,',
          '''/demo-files/DWG-104-keel-attachment-revD.pdf'', 48662,', '1'],
    array['''A2-C5'', array[0.1952, 0.1919, 0.6143, 0.4310]',
          '''A2-B5'', array[0.1714, 0.1111, 0.5429, 0.3333]', '1'],
    array['''Section A-A: the nine bolts, FR 16-18, 200 mm pitch''',
          '''Section A-A: bolt 1 and four pairs, FR 16-18, 350 mm pitch''', '1'],
    array['''B2-C6'', array[0.1667, 0.3199, 0.6310, 0.4680]',
          '''B1-C5'', array[0.1500, 0.2828, 0.5762, 0.4545]', '1'],
    array['''Section A-A: keel-head flange and fin''',
          '''Section A-A: top plate, keel head and fin''', '1']
  ];
  n int;
begin
  for i in 1 .. array_length(pairs, 1) loop
    n := (length(def) - length(replace(def, pairs[i][1], ''))) / length(pairs[i][1]);
    if n <> pairs[i][3]::int then
      raise exception 'demo_create_sandbox: expected % % times, found %; not patched', pairs[i][1], pairs[i][3], n;
    end if;
    def := replace(def, pairs[i][1], pairs[i][2]);
  end loop;
  execute def;
end
$patch$;

-- Sandboxes that already exist: the same changes, on demo rows only.
update documents d
   set title = 'Keel attachment: top plate, bolts and floors'
 where d.title = 'Keel attachment: bolts and backing plates'
   and d.project_id in (select project_id from demo_sessions where project_id is not null);

update documents d
   set file_size = 48662
 where d.file_url = '/demo-files/DWG-104-keel-attachment-revD.pdf'
   and d.project_id in (select project_id from demo_sessions where project_id is not null);

update part_references r
   set grid = 'A2-B5',
       bbox = array[0.1714, 0.1111, 0.5429, 0.3333],
       note = 'Section A-A: bolt 1 and four pairs, FR 16-18, 350 mm pitch'
 where r.note = 'Section A-A: the nine bolts, FR 16-18, 200 mm pitch'
   and r.project_id in (select project_id from demo_sessions where project_id is not null);

update part_references r
   set grid = 'B1-C5',
       bbox = array[0.1500, 0.2828, 0.5762, 0.4545],
       note = 'Section A-A: top plate, keel head and fin'
 where r.note = 'Section A-A: keel-head flange and fin'
   and r.project_id in (select project_id from demo_sessions where project_id is not null);

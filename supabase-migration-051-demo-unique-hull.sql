-- 051: every demo sandbox gets its own hull number (Dec 2026).
--
-- demo_create_sandbox (migration 049) seeded each visitor's boat with the
-- fixed hull_id 'DEMO-32-0001', and vessels.hull_id is UNIQUE. The first
-- visitor's sandbox lived for 24 hours, and every visitor after them got
-- "The demo could not start" (23505 on vessels_hull_id_key) until it expired:
-- the demo worked for one person a day.
--
-- The hull number is now derived from the sandbox's own vessel id
-- ('DEMO-' + its first 8 hex digits), so sandboxes never collide.
--
-- The function is 28 KB of seed data, so rather than restate it, this patches
-- the one literal in the live definition and refuses to run if that literal
-- is not there exactly once (an edited function would make the patch wrong).
-- Tested in a rolled-back transaction: two sandboxes created back to back,
-- next to a live one, each complete (12 work packages, 5 NCRs, 5 change
-- orders, 11 parts, 6 members).

do $patch$
declare
  old_literal constant text := '''DEMO-32-0001''';
  new_expr constant text := '''DEMO-'' || upper(left(replace(v_vessel::text, ''-'', ''''), 8))';
  def text := pg_get_functiondef('public.demo_create_sandbox(uuid,text)'::regprocedure);
  n int;
begin
  n := (length(def) - length(replace(def, old_literal, ''))) / length(old_literal);
  if n <> 1 then
    raise exception 'demo_create_sandbox: expected the hull literal once, found % times; not patched', n;
  end if;
  execute replace(def, old_literal, new_expr);
end
$patch$;

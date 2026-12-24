alter table dungeon.staff_roles drop constraint staff_roles_role_check,
  add constraint staff_roles_role_check check (role in ('author','designer','publisher','operator'));

-- Only untouched drafts still have their original timestamp.
alter table dungeon.adventures add column created_at timestamptz;
update dungeon.adventures set created_at = updated where revision = 1;
alter table dungeon.adventures alter column created_at set default now();

-- Limit account lookup to creators with saved adventures.
create view dungeon.adventure_directory as
select a.id, a.revision, a.archived, a.created_at, a.updated,
       a.draft->>'title' as title, jsonb_array_length(a.draft->'scenes') as scenes,
       coalesce(nullif(u.email,''),a.owner_id::text) as creator
from dungeon.adventures a join auth.users u on u.id = a.owner_id;
revoke all on dungeon.adventure_directory from public, anon, authenticated, service_role;
grant select on dungeon.adventure_directory to dungeon_runtime;
grant delete on dungeon.adventures to dungeon_runtime;

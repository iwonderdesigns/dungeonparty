-- Private local practice catalog. Only the database owner enrolls staff.
set search_path = dungeon, pg_catalog;
create table staff_roles (
  user_id uuid references auth.users, role text check (role in ('author','designer','publisher')),
  active boolean not null default true, primary key(user_id,role)
);
create table drafts (
  id uuid primary key, owner_id uuid not null references auth.users,
  kind text not null check(kind in ('campaign','preset')),
  document jsonb not null, created_at timestamptz not null default now()
);
create table releases (
  id uuid primary key, actor uuid not null references auth.users,
  campaign_id uuid not null references campaigns,
  revision uuid not null, rules uuid not null references rule_revisions,
  previous uuid references releases, restored_from uuid references releases,
  created_at timestamptz not null default now(),
  foreign key(campaign_id,revision) references campaign_revisions(campaign_id,id),
  unique(campaign_id,revision,id)
);
alter table campaigns add column current_release uuid,
  add foreign key(id,current_revision,current_release) references releases(campaign_id,revision,id);
revoke all on staff_roles,drafts,releases from public,anon,authenticated,service_role;
grant select on staff_roles,drafts,releases to dungeon_runtime;
grant insert on drafts,releases,campaigns,campaign_revisions,rule_revisions to dungeon_runtime;
grant update(current_revision,current_release) on campaigns to dungeon_runtime;
reset search_path;

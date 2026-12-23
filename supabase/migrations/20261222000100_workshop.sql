create table dungeon.adventures (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 draft jsonb not null, revision integer not null default 1, archived boolean not null default false,
 updated timestamptz not null default now()
);
create index on dungeon.adventures(owner_id, updated desc);
create table dungeon.host_passes (
 code text primary key, subject uuid not null references auth.users on delete cascade,
 revision uuid not null references dungeon.campaign_revisions, expires timestamptz default now()+interval '10 minutes'
);
grant select,insert,update on dungeon.adventures to dungeon_runtime;
grant select,insert,delete on dungeon.host_passes to dungeon_runtime;

-- Local practice only. Grant login separately with a fresh development password.
create role dungeon_runtime nologin;
create schema dungeon;
revoke all on schema dungeon from public, anon, authenticated, service_role;
grant usage on schema dungeon to dungeon_runtime;
set search_path = dungeon, pg_catalog;

create table campaigns (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  current_revision uuid,
  created_at timestamptz not null default now()
);
create table campaign_revisions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns,
  version text not null,
  manifest jsonb not null,
  created_at timestamptz not null default now(),
  unique (campaign_id, version), unique (campaign_id, id)
);
alter table campaigns add foreign key (id,current_revision) references campaign_revisions(campaign_id,id);
create table rule_revisions (
  id uuid primary key default gen_random_uuid(),
  version text unique not null,
  effective_rules jsonb not null,
  rule_sources jsonb not null,
  created_at timestamptz not null default now()
);
create table rooms (
  id uuid primary key default gen_random_uuid(),
  phase text not null default 'lobby' check (phase in ('lobby','active','ended')),
  seq bigint not null default 0 check (seq between 0 and 9007199254740991),
  campaign_revision uuid not null references campaign_revisions,
  rule_revision uuid not null references rule_revisions,
  effective_rules jsonb not null, rule_sources jsonb not null,
  engine_version int not null default 1, state_version int not null default 1,
  snapshot jsonb not null,
  channel_epoch bigint not null default 1,
  created_at timestamptz not null default now()
);
create table seats (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms on delete cascade,
  slot smallint not null check (slot between 0 and 6),
  owner_id uuid not null references auth.users,
  binding int not null default 1,
  created_at timestamptz not null default now(),
  unique(room_id,slot), unique(room_id,owner_id), unique(room_id,id)
);
create index on seats(owner_id);
create table invites (
  room_id uuid primary key references rooms on delete cascade,
  verifier text unique not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 hour'
);
create table recovery (
  seat_id uuid primary key references seats on delete cascade,
  verifier text unique not null,
  created_at timestamptz not null default now()
);
create table receipts (
  subject uuid not null, request_id uuid not null,
  seat_id uuid not null references seats on delete cascade,
  binding int not null, fingerprint text not null,
  created_at timestamptz not null default now(),
  primary key(subject, request_id)
);
create table actions (
  room_id uuid not null references rooms on delete cascade,
  seq bigint not null, command_id uuid not null,
  seat_id uuid not null, binding int not null,
  fingerprint text not null, kind text not null,
  created_at timestamptz not null default now(),
  primary key(room_id,seq), unique(room_id,command_id),
  foreign key(room_id,seat_id) references seats(room_id,id)
);
create table attempts (
  bucket text primary key, hits int not null,
  created_at timestamptz not null default now()
);

revoke all on all tables in schema dungeon from public, anon, authenticated, service_role;
grant select on all tables in schema dungeon to dungeon_runtime;
grant insert on rooms,seats,invites,recovery,receipts,actions,attempts to dungeon_runtime;
grant update(phase,seq,snapshot,channel_epoch) on rooms to dungeon_runtime;
grant update(owner_id,binding) on seats to dungeon_runtime;
grant update(verifier) on recovery to dungeon_runtime;
grant update(hits,created_at) on attempts to dungeon_runtime;
reset search_path;

create table dungeon.agent_grants (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users on delete cascade,
 issuer text not null,
 client text not null,
 redirect_uri text not null,
 challenge text not null,
 session_box text not null,
 code_hash text unique,
 access_hash text unique,
 refresh_hash text unique,
 access_until timestamptz,
 expires timestamptz not null,
 created timestamptz not null default now()
);
create index on dungeon.agent_grants(owner_id);
revoke all on dungeon.agent_grants from public, anon, authenticated, service_role;
grant select, insert, update, delete on dungeon.agent_grants to dungeon_runtime;

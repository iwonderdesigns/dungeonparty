-- Private, immutable rendering source. Never read through the browser Data API.
create table dungeon.story_atlases (
  revision uuid primary key references dungeon.campaign_revisions,
  layout jsonb not null,
  artwork bytea
);
revoke all on dungeon.story_atlases from public, anon, authenticated, service_role;
grant select, insert on dungeon.story_atlases to dungeon_runtime;

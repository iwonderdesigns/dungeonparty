-- Private, immutable copies. Only the room image handler serves these bytes.
create table dungeon.revision_images (
  revision uuid not null references dungeon.campaign_revisions,
  asset uuid not null,
  artwork bytea not null,
  primary key (revision, asset)
);
revoke all on dungeon.revision_images from public, anon, authenticated, service_role;
grant select, insert on dungeon.revision_images to dungeon_runtime;

create index adventures_updated_id on dungeon.adventures(updated desc, id);
create index rooms_open_created_id on dungeon.rooms(created_at desc, id)
  where phase <> 'ended';

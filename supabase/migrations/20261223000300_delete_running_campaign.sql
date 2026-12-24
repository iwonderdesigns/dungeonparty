-- Seats, return codes, admission receipts, invitations and actions cascade
-- from the room. Campaign revisions and accounts are independent.
grant delete on dungeon.rooms to dungeon_runtime;

create function dungeon.notify_room_deleted() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb,'room.refresh',
    'room:'||old.id::text||':'||old.channel_epoch::text,true);
  return old;
exception when others then
  -- Clients also poll their authorized version endpoint.
  return old;
end;
$$;
revoke all on function dungeon.notify_room_deleted() from public,anon,authenticated,service_role;
create trigger dungeon_room_deleted after delete on dungeon.rooms
  for each row execute function dungeon.notify_room_deleted();

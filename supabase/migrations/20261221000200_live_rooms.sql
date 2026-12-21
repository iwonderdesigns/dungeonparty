alter table dungeon.rooms drop constraint rooms_phase_check,
  add constraint rooms_phase_check check (phase in ('lobby','active','paused','ended')),
  add column dm_deadline timestamptz;
-- Existing active rooms must be explicitly resumed after the upgrade.
update dungeon.rooms set dm_deadline = now() where phase='active';
alter table dungeon.rooms add constraint active_lease check ((phase='active') = (dm_deadline is not null));
grant update(dm_deadline) on dungeon.rooms to dungeon_runtime;
alter table dungeon.actions alter column seat_id drop not null, alter column binding drop not null,
  add constraint action_actor check (
    (kind='lease_expired' and seat_id is null and binding is null) or
    (kind<>'lease_expired' and seat_id is not null and binding is not null)
  );

-- Only the policy needs this function. No grants on the private schema.
create function dungeon.can_receive(topic_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from dungeon.seats s join dungeon.rooms r on r.id=s.room_id
    where s.owner_id=(select auth.uid()) and topic_name='room:'||r.id::text||':'||r.channel_epoch::text
  );
$$;
revoke all on function dungeon.can_receive(text) from public,anon,authenticated,service_role;
grant execute on function dungeon.can_receive(text) to authenticated;
create policy dungeon_room_receive on realtime.messages for select to authenticated
  using (extension='broadcast' and topic=(select realtime.topic())
    and (select dungeon.can_receive(realtime.topic())));

create function dungeon.notify_room() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.channel_epoch<>new.channel_epoch then
    perform realtime.send('{}'::jsonb,'room.refresh','room:'||old.id::text||':'||old.channel_epoch::text,true);
  end if;
  perform realtime.send(jsonb_build_object('version',new.seq::text),'game.updated',
    'room:'||new.id::text||':'||new.channel_epoch::text,true);
  return new;
exception when others then
  -- The version endpoint recovers missed notices. Never roll back gameplay for a socket.
  return new;
end;
$$;
revoke all on function dungeon.notify_room() from public,anon,authenticated,service_role;
create trigger dungeon_room_notice after update of seq,channel_epoch on dungeon.rooms
  for each row when (old.seq<>new.seq or old.channel_epoch<>new.channel_epoch)
  execute function dungeon.notify_room();

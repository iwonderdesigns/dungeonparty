-- Execute against a disposable local stack after the browser suite.
-- Use the migration owner. All test messages and role changes roll back.
begin;
do $$
declare
  subject uuid;
  own text;
  other text;
  visible int;
begin
  select s.owner_id, 'room:'||r.id||':'||r.channel_epoch into strict subject,own
    from dungeon.rooms r join dungeon.seats s on s.room_id=r.id limit 1;
  select 'room:'||r.id||':'||r.channel_epoch into strict other from dungeon.rooms r
    where not exists(select 1 from dungeon.seats s where s.room_id=r.id and s.owner_id=subject) limit 1;
  if has_schema_privilege('authenticated','dungeon','usage') or has_schema_privilege('anon','dungeon','usage')
    or has_table_privilege('dungeon_runtime','dungeon.campaign_revisions','update') then
    raise exception 'unexpected direct access';
  end if;
  perform realtime.send('{}'::jsonb,'test',own,true);
  perform realtime.send('{}'::jsonb,'test',other,true);
  perform set_config('request.jwt.claim.sub',subject::text,true);
  set local role authenticated;
  perform set_config('realtime.topic',own,true);
  select count(*) into visible from realtime.messages where event='test' and topic=own;
  if visible<>1 then raise exception 'membership policy denied member'; end if;
  perform set_config('realtime.topic',other,true);
  if exists(select 1 from realtime.messages where event='test') then raise exception 'cross-room leak'; end if;
  perform set_config('realtime.topic',own,true);
  begin
    insert into realtime.messages(topic,event,extension,private,payload)
      values(own,'forged','broadcast',true,'{}');
    raise exception 'unexpected browser write';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

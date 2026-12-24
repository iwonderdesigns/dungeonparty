-- Embedded practice has no Storage or Workshop.
do $$
begin
  if to_regclass('storage.buckets') is null then return; end if;
  insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
    values ('story-maps','story-maps',false,4194304,array['image/webp']);
  create policy story_map_read on storage.objects for select to authenticated
    using (bucket_id='story-maps' and (storage.foldername(name))[1]=(select auth.uid())::text
      and (select auth.jwt()->>'is_anonymous')='false');
  create policy story_map_insert on storage.objects for insert to authenticated
    with check (bucket_id='story-maps' and (storage.foldername(name))[1]=(select auth.uid())::text
      and (select auth.jwt()->>'is_anonymous')='false');
end;
$$;

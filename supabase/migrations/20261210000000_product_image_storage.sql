do $$
begin
  if not exists (
    select 1
    from storage.buckets
    where id = 'productos'
  ) then
    raise exception 'The productos storage bucket must exist before applying this migration.';
  end if;
end
$$;

update storage.buckets
set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/webp', 'image/jpeg']
where id = 'productos';

drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'productos'
  and exists (
    select 1
    from public.perfiles
    where perfiles.id = (select auth.uid())
      and perfiles.rol = 'admin'
      and perfiles.activo is true
  )
);

drop policy if exists "Admins can update product images" on storage.objects;
create policy "Admins can update product images"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'productos'
  and exists (
    select 1
    from public.perfiles
    where perfiles.id = (select auth.uid())
      and perfiles.rol = 'admin'
      and perfiles.activo is true
  )
)
with check (
  bucket_id = 'productos'
  and exists (
    select 1
    from public.perfiles
    where perfiles.id = (select auth.uid())
      and perfiles.rol = 'admin'
      and perfiles.activo is true
  )
);

drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'productos'
  and exists (
    select 1
    from public.perfiles
    where perfiles.id = (select auth.uid())
      and perfiles.rol = 'admin'
      and perfiles.activo is true
  )
);

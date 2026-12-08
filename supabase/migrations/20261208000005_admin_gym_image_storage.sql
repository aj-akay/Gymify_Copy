insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gym-images',
  'gym-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Anyone can view published gym photos"
  on storage.objects for select
  using (bucket_id = 'gym-images');

create policy "Admins can upload gym photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'gym-images'
    and exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  );

create policy "Admins can delete gym photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'gym-images'
    and exists (
      select 1 from public.profiles
      where id = auth.uid() and role = 'admin'
    )
  );

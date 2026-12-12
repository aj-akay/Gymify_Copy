alter table public.gyms
  add column if not exists inquiry_id uuid unique
    references public.gym_partner_inquiries(id) on delete set null;

with linked_gym as (
  select distinct on (a.inquiry_id) g.id, a.inquiry_id
  from public.gyms g
  join public.gym_applications a on a.id = g.application_id
  where a.inquiry_id is not null
    and g.inquiry_id is null
    and not exists (select 1 from public.gyms linked where linked.inquiry_id = a.inquiry_id)
  order by a.inquiry_id, g.id
)
update public.gyms g
set inquiry_id = linked_gym.inquiry_id
from linked_gym
where g.id = linked_gym.id;

drop policy if exists "Published demo or paid gyms are public" on public.gyms;
drop policy if exists "Published gyms are public" on public.gyms;
create policy "Published gyms are public" on public.gyms
  for select to anon, authenticated
  using (published);

drop function if exists public.admin_create_gym(
  text, text, text, text, integer, integer, text, text, text, text, text, text[], text[], uuid
);
create function public.admin_create_gym(
  p_id text,
  p_name text,
  p_area text,
  p_address text,
  p_monthly integer,
  p_day integer,
  p_category text,
  p_description text,
  p_hours text,
  p_image text,
  p_contact_url text,
  p_equipment text[],
  p_amenities text[],
  p_inquiry_id uuid
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item text;
  v_equipment_id bigint;
  v_amenity_id bigint;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Admin access required';
  end if;
  if p_inquiry_id is null or not exists (
    select 1 from public.gym_partner_inquiries i
    where i.id = p_inquiry_id
      and i.status in ('details_received', 'profile_setup')
      and not exists (select 1 from public.gyms g where g.inquiry_id = i.id)
  ) then
    raise exception 'A gym inquiry with completed form details is required';
  end if;

  insert into public.gyms (
    id, name, area, address, monthly, day, category, description, hours,
    image, featured, sample, contact_url, sort_order, published, application_id, inquiry_id
  ) values (
    p_id, trim(p_name), trim(p_area), trim(p_address), p_monthly, p_day,
    trim(p_category), coalesce(p_description, ''), coalesce(p_hours, ''),
    p_image, false, false, nullif(trim(coalesce(p_contact_url, '')), ''), 0, false, null, p_inquiry_id
  );

  foreach v_item in array coalesce(p_equipment, '{}'::text[]) loop
    if trim(v_item) <> '' then
      insert into public.equipment (name)
      values (trim(v_item))
      on conflict (name) do update set name = excluded.name
      returning id into v_equipment_id;
      insert into public.gym_equipment (gym_id, equipment_id)
      values (p_id, v_equipment_id) on conflict do nothing;
    end if;
  end loop;

  foreach v_item in array coalesce(p_amenities, '{}'::text[]) loop
    if trim(v_item) <> '' then
      insert into public.amenities (name)
      values (trim(v_item))
      on conflict (name) do update set name = excluded.name
      returning id into v_amenity_id;
      insert into public.gym_amenities (gym_id, amenity_id)
      values (p_id, v_amenity_id) on conflict do nothing;
    end if;
  end loop;

  update public.gym_partner_inquiries
  set status = 'profile_setup', reviewed_at = now()
  where id = p_inquiry_id and status = 'details_received';

  return p_id;
end;
$$;

revoke all on function public.admin_create_gym(
  text, text, text, text, integer, integer, text, text, text, text, text, text[], text[], uuid
) from public, anon, authenticated;
grant execute on function public.admin_create_gym(
  text, text, text, text, integer, integer, text, text, text, text, text, text[], text[], uuid
) to authenticated;

create or replace function public.admin_set_gym_published(p_gym_id text, p_published boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous boolean;
  v_inquiry_id uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Admin access required';
  end if;
  if p_published is null then raise exception 'Publication state is required'; end if;

  select g.published, coalesce(g.inquiry_id, a.inquiry_id)
  into v_previous, v_inquiry_id
  from public.gyms g
  left join public.gym_applications a on a.id = g.application_id
  where g.id = p_gym_id;
  if not found then raise exception 'Gym not found'; end if;

  update public.gyms set published = p_published where id = p_gym_id;
  if p_published and v_inquiry_id is not null then
    update public.gym_partner_inquiries
    set status = 'published', reviewed_at = now()
    where id = v_inquiry_id;
  end if;
  return v_previous;
end;
$$;

revoke all on function public.admin_set_gym_published(text, boolean) from public, anon, authenticated;
grant execute on function public.admin_set_gym_published(text, boolean) to authenticated;

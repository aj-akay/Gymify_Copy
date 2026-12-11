create or replace function public.admin_update_gym(
  p_gym_id text,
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
  p_amenities text[]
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
  v_updated_id text;
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Admin access required';
  end if;

  update public.gyms
  set name = trim(p_name),
      area = trim(p_area),
      address = trim(p_address),
      monthly = p_monthly,
      day = p_day,
      category = trim(p_category),
      description = coalesce(p_description, ''),
      hours = coalesce(p_hours, ''),
      image = p_image,
      contact_url = nullif(trim(coalesce(p_contact_url, '')), '')
  where id = p_gym_id
  returning id into v_updated_id;

  if v_updated_id is null then
    raise exception 'Gym not found';
  end if;

  delete from public.gym_equipment where gym_id = p_gym_id;
  delete from public.gym_amenities where gym_id = p_gym_id;

  foreach v_item in array coalesce(p_equipment, '{}'::text[]) loop
    if trim(v_item) <> '' then
      insert into public.equipment (name)
      values (trim(v_item))
      on conflict (name) do update set name = excluded.name
      returning id into v_equipment_id;

      insert into public.gym_equipment (gym_id, equipment_id)
      values (p_gym_id, v_equipment_id)
      on conflict do nothing;
    end if;
  end loop;

  foreach v_item in array coalesce(p_amenities, '{}'::text[]) loop
    if trim(v_item) <> '' then
      insert into public.amenities (name)
      values (trim(v_item))
      on conflict (name) do update set name = excluded.name
      returning id into v_amenity_id;

      insert into public.gym_amenities (gym_id, amenity_id)
      values (p_gym_id, v_amenity_id)
      on conflict do nothing;
    end if;
  end loop;

  return v_updated_id;
end;
$$;

revoke all on function public.admin_update_gym(
  text, text, text, text, integer, integer, text, text, text, text, text, text[], text[]
) from public, anon, authenticated;
grant execute on function public.admin_update_gym(
  text, text, text, text, integer, integer, text, text, text, text, text, text[], text[]
) to authenticated;

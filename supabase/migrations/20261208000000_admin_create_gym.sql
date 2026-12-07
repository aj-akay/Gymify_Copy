create or replace function public.admin_create_gym(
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
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Admin access required';
  end if;

  insert into public.gyms (
    id, name, area, address, monthly, day, category, description, hours,
    image, featured, sample, contact_url, sort_order, published
  ) values (
    p_id, trim(p_name), trim(p_area), trim(p_address), p_monthly, p_day,
    trim(p_category), coalesce(p_description, ''), coalesce(p_hours, ''),
    p_image, false, false, nullif(trim(coalesce(p_contact_url, '')), ''), 0, true
  );

  foreach v_item in array coalesce(p_equipment, '{}'::text[]) loop
    if trim(v_item) <> '' then
      insert into public.equipment (name)
      values (trim(v_item))
      on conflict (name) do update set name = excluded.name
      returning id into v_equipment_id;

      insert into public.gym_equipment (gym_id, equipment_id)
      values (p_id, v_equipment_id)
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
      values (p_id, v_amenity_id)
      on conflict do nothing;
    end if;
  end loop;

  return p_id;
end;
$$;

revoke all on function public.admin_create_gym(
  text, text, text, text, integer, integer, text, text, text, text, text, text[], text[]
) from public, anon, authenticated;
grant execute on function public.admin_create_gym(
  text, text, text, text, integer, integer, text, text, text, text, text, text[], text[]
) to authenticated;

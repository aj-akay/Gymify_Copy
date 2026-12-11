alter table public.profiles
  add column terms_version text,
  add column terms_accepted_at timestamptz;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_role public.account_role;
  accepted_terms_version text := new.raw_user_meta_data ->> 'terms_version';
begin
  if coalesce(new.raw_user_meta_data ->> 'role', 'gym_goer') not in ('gym_goer', 'trainer') then
    raise exception 'Unsupported account role';
  end if;
  if coalesce(new.raw_app_meta_data ->> 'provider', '') = 'email'
    and accepted_terms_version is distinct from '2026-12-12' then
    raise exception 'Terms and Conditions acceptance is required';
  end if;
  if accepted_terms_version is not null and accepted_terms_version <> '2026-12-12' then
    raise exception 'Terms and Conditions version is invalid';
  end if;

  selected_role := coalesce(new.raw_user_meta_data ->> 'role', 'gym_goer')::public.account_role;
  insert into public.profiles (id, display_name, role, terms_version, terms_accepted_at)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(coalesce(new.email, 'member'), '@', 1)),
    selected_role,
    accepted_terms_version,
    case when accepted_terms_version = '2026-12-12' then now() else null end
  );
  if selected_role = 'trainer' then
    insert into public.trainer_profiles (user_id, display_name)
    values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(coalesce(new.email, 'member'), '@', 1)));
    insert into public.trainer_private (user_id) values (new.id);
  end if;
  insert into public.subscriptions (user_id, tier, status) values (new.id, 'free', 'free');
  return new;
end;
$$;

create function public.record_terms_acceptance(p_terms_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'An authenticated account is required';
  end if;
  if p_terms_version is distinct from '2026-12-12' then
    raise exception 'Terms and Conditions version is invalid';
  end if;
  update public.profiles
  set terms_version = p_terms_version, terms_accepted_at = now()
  where id = auth.uid();
  if not found then
    raise exception 'Account profile was not found';
  end if;
end;
$$;

revoke all on function public.record_terms_acceptance(text) from public, anon;
grant execute on function public.record_terms_acceptance(text) to authenticated;

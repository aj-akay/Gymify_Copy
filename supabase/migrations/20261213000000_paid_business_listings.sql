create table public.gym_applications (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid references public.gym_partner_inquiries(id) on delete set null,
  gym_name text not null check (char_length(gym_name) between 1 and 120),
  contact_name text not null check (char_length(contact_name) between 1 and 80),
  email text not null check (char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 30),
  location text not null check (char_length(location) between 1 and 250),
  application_status text not null default 'pending'
    check (application_status in ('pending', 'approved', 'declined')),
  gym_id text unique references public.gyms(id) on delete set null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id)
);

alter table public.gyms
  add column application_id uuid unique references public.gym_applications(id) on delete set null;

create table public.gym_plan_requests (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.gym_applications(id) on delete cascade,
  tier text not null check (tier in ('better', 'best')),
  amount integer not null check (amount in (1500, 2500)),
  payment_reference text not null check (char_length(payment_reference) between 4 and 100),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id)
);
create unique index gym_plan_one_pending_per_application
  on public.gym_plan_requests(application_id) where status = 'pending';
create index gym_plan_requests_review_queue
  on public.gym_plan_requests(status, submitted_at desc);

create table public.gym_business_subscriptions (
  application_id uuid primary key references public.gym_applications(id) on delete cascade,
  tier text not null check (tier in ('better', 'best')),
  status text not null check (status in ('active', 'canceled')),
  current_period_end timestamptz not null,
  updated_at timestamptz not null default now()
);

update public.profiles set role = 'gym_goer' where role = 'gym_partner';

alter table public.gym_applications enable row level security;
alter table public.gym_plan_requests enable row level security;
alter table public.gym_business_subscriptions enable row level security;
revoke all on public.gym_applications, public.gym_plan_requests, public.gym_business_subscriptions
  from anon, authenticated;

create or replace function public.has_active_business_subscription(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_subscriptions
    where user_id = p_user_id and status = 'active' and current_period_end > now()
  );
$$;

create or replace function public.has_active_gym_subscription(p_application_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_application_id is not null and exists (
    select 1 from public.gym_business_subscriptions
    where application_id = p_application_id and status = 'active' and current_period_end > now()
  );
$$;

revoke all on function public.has_active_business_subscription(uuid) from public, anon, authenticated;
grant execute on function public.has_active_business_subscription(uuid) to anon, authenticated;
revoke all on function public.has_active_gym_subscription(uuid) from public, anon, authenticated;
grant execute on function public.has_active_gym_subscription(uuid) to anon, authenticated;

drop policy if exists "Published gyms are public" on public.gyms;
drop policy if exists "Partners view assigned gyms" on public.gyms;
drop policy if exists "Approved partners edit their own gyms" on public.gyms;
create policy "Published demo or paid gyms are public" on public.gyms
  for select to anon, authenticated
  using (published and (sample or public.has_active_gym_subscription(application_id)));

drop policy if exists "Verified trainers are discoverable" on public.trainer_profiles;
create policy "Paid approved trainers are discoverable" on public.trainer_profiles
  for select to anon, authenticated
  using (
    verification_status = 'approved'
    and is_active
    and public.has_active_business_subscription(user_id)
  );

drop policy if exists "Partners see own gym assignments" on public.gym_partners;
revoke all on public.gym_partners from anon, authenticated;
revoke update (name, area, address, monthly, day, category, description, hours, image, contact_url)
  on public.gyms from authenticated;

create or replace function public.admin_create_gym_application(
  p_gym_name text,
  p_contact_name text,
  p_email text,
  p_phone text,
  p_location text,
  p_tier text,
  p_payment_reference text,
  p_inquiry_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application_id uuid;
  v_amount integer;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Admin access required';
  end if;
  if p_email is null or char_length(trim(p_email)) > 254
    or trim(p_email) !~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Provide a valid email address';
  end if;
  if p_tier is null or p_tier not in ('better', 'best') then raise exception 'Choose the Better or Best plan'; end if;
  if char_length(trim(coalesce(p_payment_reference, ''))) not between 4 and 100 then
    raise exception 'Provide a valid GCash payment reference';
  end if;
  v_amount := case p_tier when 'better' then 1500 when 'best' then 2500 end;

  insert into public.gym_applications (
    inquiry_id, gym_name, contact_name, email, phone, location, created_by
  ) values (
    p_inquiry_id, trim(p_gym_name), trim(p_contact_name), lower(trim(p_email)),
    nullif(trim(coalesce(p_phone, '')), ''), trim(p_location), auth.uid()
  ) returning id into v_application_id;

  insert into public.gym_plan_requests (
    application_id, tier, amount, payment_reference
  ) values (
    v_application_id, p_tier, v_amount, trim(p_payment_reference)
  );
  return v_application_id;
end;
$$;

create or replace function public.admin_submit_gym_plan_request(
  p_application_id uuid,
  p_tier text,
  p_payment_reference text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request_id uuid;
  v_amount integer;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Admin access required';
  end if;
  if p_tier is null or p_tier not in ('better', 'best') then raise exception 'Choose the Better or Best plan'; end if;
  if char_length(trim(coalesce(p_payment_reference, ''))) not between 4 and 100 then
    raise exception 'Provide a valid GCash payment reference';
  end if;
  if not exists (
    select 1 from public.gym_applications
    where id = p_application_id and application_status in ('pending', 'approved')
  ) then raise exception 'Eligible gym application not found'; end if;
  v_amount := case p_tier when 'better' then 1500 when 'best' then 2500 end;
  insert into public.gym_plan_requests(application_id, tier, amount, payment_reference)
  values (p_application_id, p_tier, v_amount, trim(p_payment_reference))
  returning id into v_request_id;
  return v_request_id;
end;
$$;

create or replace function public.admin_review_gym_plan_request(p_request_id uuid, p_decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.gym_plan_requests%rowtype;
  v_period_end timestamptz;
  v_application_status text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Admin access required';
  end if;
  if p_decision is null or p_decision not in ('approved', 'declined') then raise exception 'Invalid review decision'; end if;
  select * into v_request from public.gym_plan_requests where id = p_request_id for update;
  if not found then raise exception 'Gym plan request not found'; end if;
  if v_request.status <> 'pending' then raise exception 'Gym plan request is no longer pending'; end if;
  select application_status into v_application_status
  from public.gym_applications where id = v_request.application_id for update;
  if p_decision = 'approved' and v_application_status = 'declined' then
    raise exception 'Declined gym application cannot be approved';
  end if;

  update public.gym_plan_requests
  set status = p_decision, reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_request_id;

  if p_decision = 'approved' then
    select case when current_period_end > now() then current_period_end else now() end
      into v_period_end
      from public.gym_business_subscriptions
      where application_id = v_request.application_id;
    v_period_end := coalesce(v_period_end, now()) + interval '30 days';
    insert into public.gym_business_subscriptions(application_id, tier, status, current_period_end, updated_at)
    values (v_request.application_id, v_request.tier, 'active', v_period_end, now())
    on conflict (application_id) do update set
      tier = excluded.tier, status = 'active', current_period_end = excluded.current_period_end,
      updated_at = now();
    update public.gym_applications
    set application_status = 'approved', reviewed_at = now(), reviewed_by = auth.uid()
    where id = v_request.application_id;
  end if;
end;
$$;

drop function if exists public.admin_create_gym(
  text, text, text, text, integer, integer, text, text, text, text, text, text[], text[]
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
  p_application_id uuid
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
  if not exists (
    select 1 from public.gym_applications a
    join public.gym_business_subscriptions s on s.application_id = a.id
    where a.id = p_application_id
      and a.application_status = 'approved'
      and a.gym_id is null
      and s.status = 'active'
      and s.current_period_end > now()
  ) then raise exception 'A verified, active gym application and payment are required'; end if;

  insert into public.gyms (
    id, name, area, address, monthly, day, category, description, hours,
    image, featured, sample, contact_url, sort_order, published, application_id
  ) values (
    p_id, trim(p_name), trim(p_area), trim(p_address), p_monthly, p_day,
    trim(p_category), coalesce(p_description, ''), coalesce(p_hours, ''),
    p_image, false, false, nullif(trim(coalesce(p_contact_url, '')), ''), 0, true, p_application_id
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

  update public.gym_applications set gym_id = p_id where id = p_application_id;
  return p_id;
end;
$$;

revoke all on function public.admin_create_gym_application(text, text, text, text, text, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.admin_create_gym_application(text, text, text, text, text, text, text, uuid)
  to authenticated;
revoke all on function public.admin_submit_gym_plan_request(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_submit_gym_plan_request(uuid, text, text)
  to authenticated;
revoke all on function public.admin_review_gym_plan_request(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_review_gym_plan_request(uuid, text) to authenticated;
revoke all on function public.admin_create_gym(
  text, text, text, text, integer, integer, text, text, text, text, text, text[], text[], uuid
) from public, anon, authenticated;
grant execute on function public.admin_create_gym(
  text, text, text, text, integer, integer, text, text, text, text, text, text[], text[], uuid
) to authenticated;
revoke all on function public.admin_invite_partner(text, text, text) from public, anon, authenticated;

create or replace function public.admin_review_trainer_profile(p_user_id uuid, p_decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Admin access required';
  end if;
  if p_decision is null or p_decision not in ('approved', 'rejected') then raise exception 'Invalid review decision'; end if;
  if p_decision = 'approved' and not public.has_active_business_subscription(p_user_id) then
    raise exception 'An active Better or Best payment is required before approving a public coach profile';
  end if;
  update public.trainer_profiles set verification_status = p_decision where user_id = p_user_id;
  if not found then raise exception 'Trainer profile not found'; end if;
end;
$$;

create or replace function public.submit_business_plan_request(p_tier text, p_payment_reference text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_amount integer;
  v_request_id uuid;
begin
  select role::text into v_role from public.profiles where id = auth.uid();
  if v_role is distinct from 'trainer' then raise exception 'Coach account required'; end if;
  if p_tier is null or p_tier not in ('better', 'best') then raise exception 'Invalid business plan'; end if;
  if char_length(trim(coalesce(p_payment_reference, ''))) not between 4 and 100 then
    raise exception 'Provide a valid GCash payment reference';
  end if;
  v_amount := case p_tier when 'better' then 1500 when 'best' then 2500 end;
  insert into public.business_plan_requests(user_id, tier, amount, payment_reference)
  values (auth.uid(), p_tier, v_amount, trim(p_payment_reference))
  returning id into v_request_id;
  return v_request_id;
end;
$$;

create or replace function public.submit_trainer_request(
  p_trainer_id uuid,
  p_kind public.request_kind,
  p_message text default '',
  p_requested_start timestamptz default null,
  p_requested_end timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  is_premium boolean;
  monthly_limit integer;
  request_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.profiles where id = current_user_id and role = 'gym_goer') then
    raise exception 'Only gym-goer accounts can contact trainers';
  end if;
  if not exists (
    select 1 from public.trainer_profiles t
    where t.user_id = p_trainer_id and t.verification_status = 'approved' and t.is_active
      and public.has_active_business_subscription(t.user_id)
  ) then raise exception 'Trainer is not available'; end if;

  perform 1 from public.profiles where id = current_user_id for update;
  select coalesce(s.tier = 'premium' and s.status in ('active', 'trialing'), false)
    into is_premium from public.subscriptions s where s.user_id = current_user_id;
  monthly_limit := case when is_premium then 20 else 5 end;
  if (
    select count(*) from public.trainer_requests
    where requester_id = current_user_id and created_at >= date_trunc('month', now())
  ) >= monthly_limit then raise exception 'Monthly trainer request limit reached'; end if;

  if p_kind = 'connection' then
    if exists (
      select 1 from public.trainer_requests
      where requester_id = current_user_id and trainer_id = p_trainer_id
        and kind = 'connection' and status in ('pending', 'accepted')
    ) then raise exception 'A connection request already exists'; end if;
  else
    if p_requested_start is null or p_requested_end is null
      or p_requested_start <= now()
      or p_requested_start > now() + interval '30 days'
      or p_requested_end <= p_requested_start then
      raise exception 'Choose an available future time within the next 30 days';
    end if;
    if not exists (
      select 1 from public.trainer_requests
      where requester_id = current_user_id and trainer_id = p_trainer_id
        and kind = 'connection' and status = 'accepted'
    ) then raise exception 'Trainer connection must be accepted first'; end if;
    if not exists (
      select 1 from public.trainer_availability a
      where a.trainer_id = p_trainer_id
        and extract(dow from p_requested_start at time zone a.timezone) = a.weekday
        and (p_requested_start at time zone a.timezone)::time >= a.starts_at
        and (p_requested_end at time zone a.timezone)::time <= a.ends_at
    ) then raise exception 'Requested time is not within the trainer availability'; end if;
  end if;

  insert into public.trainer_requests (
    requester_id, trainer_id, kind, message, requested_start, requested_end
  ) values (
    current_user_id, p_trainer_id, p_kind, coalesce(p_message, ''),
    p_requested_start, p_requested_end
  ) returning id into request_id;
  return request_id;
end;
$$;

create or replace function public.record_business_analytics_event(
  p_entity_type text, p_entity_id text, p_event_type text, p_visitor_key uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_entity_type not in ('gym', 'trainer') or p_event_type not in ('profile_view', 'contact_click') then
    raise exception 'Invalid analytics event';
  end if;
  if p_visitor_key is null then raise exception 'Visitor key required'; end if;
  if p_entity_type = 'gym' and not exists (
    select 1 from public.gyms g
    where g.id = p_entity_id and g.published
      and (g.sample or public.has_active_gym_subscription(g.application_id))
  ) then return; end if;
  if p_entity_type = 'trainer' and not exists (
    select 1 from public.trainer_profiles t
    where t.user_id::text = p_entity_id and t.verification_status = 'approved'
      and t.is_active and public.has_active_business_subscription(t.user_id)
  ) then return; end if;
  insert into public.business_analytics_events(entity_type, entity_id, event_type, visitor_key)
  values (p_entity_type, p_entity_id, p_event_type, p_visitor_key)
  on conflict do nothing;
end;
$$;

revoke all on function public.admin_review_trainer_profile(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_review_trainer_profile(uuid, text) to authenticated;
revoke all on function public.submit_business_plan_request(text, text) from public, anon, authenticated;
grant execute on function public.submit_business_plan_request(text, text) to authenticated;
revoke all on function public.submit_trainer_request(uuid, public.request_kind, text, timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.submit_trainer_request(uuid, public.request_kind, text, timestamptz, timestamptz)
  to authenticated;
revoke all on function public.record_business_analytics_event(text, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.record_business_analytics_event(text, text, text, uuid)
  to anon, authenticated;

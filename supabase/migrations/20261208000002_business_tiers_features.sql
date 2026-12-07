alter table public.gyms
  add column if not exists tagline text not null default '',
  add column if not exists programs jsonb not null default '[]'::jsonb,
  add column if not exists services jsonb not null default '[]'::jsonb,
  add column if not exists portfolio jsonb not null default '[]'::jsonb;

alter table public.gyms
  add constraint gyms_tagline_length check (char_length(tagline) <= 180),
  add constraint gyms_programs_array check (jsonb_typeof(programs) = 'array'),
  add constraint gyms_services_array check (jsonb_typeof(services) = 'array'),
  add constraint gyms_portfolio_array check (jsonb_typeof(portfolio) = 'array');

alter table public.trainer_profiles
  add column if not exists tagline text not null default '',
  add column if not exists programs jsonb not null default '[]'::jsonb,
  add column if not exists services jsonb not null default '[]'::jsonb,
  add column if not exists portfolio jsonb not null default '[]'::jsonb;

alter table public.trainer_profiles
  add constraint trainer_tagline_length check (char_length(tagline) <= 180),
  add constraint trainer_programs_array check (jsonb_typeof(programs) = 'array'),
  add constraint trainer_services_array check (jsonb_typeof(services) = 'array'),
  add constraint trainer_portfolio_array check (jsonb_typeof(portfolio) = 'array');

create table public.business_subscriptions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  tier text not null check (tier in ('better', 'best')),
  status text not null check (status in ('active', 'canceled')),
  current_period_end timestamptz not null,
  updated_at timestamptz not null default now()
);

create table public.business_plan_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  tier text not null check (tier in ('better', 'best')),
  amount integer not null check (amount in (1500, 2500)),
  payment_reference text not null check (char_length(payment_reference) between 4 and 100),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id)
);
create unique index business_plan_one_pending_per_user
  on public.business_plan_requests(user_id) where status = 'pending';
create index business_plan_requests_review_queue
  on public.business_plan_requests(status, submitted_at desc);

create table public.business_promotions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  entity_type text not null check (entity_type in ('gym', 'trainer')),
  entity_id text not null,
  title text not null check (char_length(title) between 1 and 80),
  description text not null check (char_length(description) between 1 and 300),
  promo_code text check (promo_code is null or char_length(promo_code) <= 40),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index business_promotions_active on public.business_promotions(entity_type, entity_id, starts_at, ends_at);

create table public.business_analytics_events (
  id bigint generated always as identity primary key,
  entity_type text not null check (entity_type in ('gym', 'trainer')),
  entity_id text not null,
  event_type text not null check (event_type in ('profile_view', 'contact_click')),
  visitor_key uuid not null,
  event_day date not null default ((now() at time zone 'UTC')::date),
  occurred_at timestamptz not null default now()
);
create unique index business_analytics_daily_unique
  on public.business_analytics_events(entity_type, entity_id, event_type, visitor_key, event_day);
create index business_analytics_recent on public.business_analytics_events(entity_type, entity_id, occurred_at desc);

alter table public.business_subscriptions enable row level security;
alter table public.business_plan_requests enable row level security;
alter table public.business_promotions enable row level security;
alter table public.business_analytics_events enable row level security;

revoke all on public.business_subscriptions, public.business_plan_requests,
  public.business_promotions, public.business_analytics_events from anon, authenticated;
grant select on public.business_subscriptions, public.business_plan_requests to authenticated;
grant update (tagline, programs, services, portfolio) on public.gyms to authenticated;
grant update (tagline, programs, services, portfolio) on public.trainer_profiles to authenticated;

create policy "Businesses view their own plan" on public.business_subscriptions
  for select to authenticated using (user_id = auth.uid());
create policy "Admins view business plans" on public.business_subscriptions
  for select to authenticated using (exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  ));
create policy "Businesses view their own plan requests" on public.business_plan_requests
  for select to authenticated using (user_id = auth.uid());
create policy "Admins view business plan requests" on public.business_plan_requests
  for select to authenticated using (exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  ));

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
  if v_role is null or v_role not in ('trainer', 'gym_partner') then
    raise exception 'Trainer or gym partner account required';
  end if;
  if p_tier not in ('better', 'best') then raise exception 'Invalid business plan'; end if;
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

create or replace function public.review_business_plan_request(p_request_id uuid, p_decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.business_plan_requests%rowtype;
  v_period_end timestamptz;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Admin access required';
  end if;
  if p_decision not in ('approved', 'declined') then raise exception 'Invalid review decision'; end if;
  select * into v_request from public.business_plan_requests where id = p_request_id for update;
  if not found then raise exception 'Business plan request not found'; end if;
  if v_request.status <> 'pending' then raise exception 'Business plan request is no longer pending'; end if;

  update public.business_plan_requests
  set status = p_decision, reviewed_at = now(), reviewed_by = auth.uid()
  where id = p_request_id;

  if p_decision = 'approved' then
    select case when current_period_end > now() then current_period_end else now() end
      into v_period_end from public.business_subscriptions where user_id = v_request.user_id;
    v_period_end := coalesce(v_period_end, now()) + interval '30 days';
    insert into public.business_subscriptions(user_id, tier, status, current_period_end, updated_at)
    values (v_request.user_id, v_request.tier, 'active', v_period_end, now())
    on conflict (user_id) do update set
      tier = excluded.tier, status = 'active', current_period_end = excluded.current_period_end,
      updated_at = now();
  end if;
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
    select 1 from public.gyms where id = p_entity_id and published
  ) then return; end if;
  if p_entity_type = 'trainer' and not exists (
    select 1 from public.trainer_profiles where user_id::text = p_entity_id
      and verification_status = 'approved' and is_active
  ) then return; end if;
  insert into public.business_analytics_events(entity_type, entity_id, event_type, visitor_key)
  values (p_entity_type, p_entity_id, p_event_type, p_visitor_key)
  on conflict do nothing;
end;
$$;

revoke all on function public.submit_business_plan_request(text, text) from public, anon, authenticated;
grant execute on function public.submit_business_plan_request(text, text) to authenticated;
revoke all on function public.review_business_plan_request(uuid, text) from public, anon, authenticated;
grant execute on function public.review_business_plan_request(uuid, text) to authenticated;
revoke all on function public.record_business_analytics_event(text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.record_business_analytics_event(text, text, text, uuid) to anon, authenticated;

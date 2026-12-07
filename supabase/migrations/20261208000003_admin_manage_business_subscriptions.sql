alter table public.business_subscriptions
  add column if not exists cancel_at_period_end boolean not null default false;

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
    insert into public.business_subscriptions(user_id, tier, status, current_period_end, cancel_at_period_end, updated_at)
    values (v_request.user_id, v_request.tier, 'active', v_period_end, false, now())
    on conflict (user_id) do update set
      tier = excluded.tier, status = 'active', current_period_end = excluded.current_period_end,
      cancel_at_period_end = false, updated_at = now();
  end if;
end;
$$;

create or replace function public.admin_set_business_subscription_cancellation(p_user_id uuid, p_cancel boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Admin access required';
  end if;
  if p_cancel is null then raise exception 'Choose cancel or resume'; end if;
  update public.business_subscriptions
  set cancel_at_period_end = p_cancel, updated_at = now()
  where user_id = p_user_id and status = 'active' and current_period_end > now();
  if not found then raise exception 'Active business subscription not found'; end if;
end;
$$;

revoke all on function public.admin_set_business_subscription_cancellation(uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_set_business_subscription_cancellation(uuid, boolean) to authenticated;

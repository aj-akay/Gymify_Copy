-- Expand gym partnership inquiries into the complete onboarding lifecycle.
-- Existing approved inquiries represented an accepted partnership; carry them
-- forward as onboarding invitations so the owner can continue through setup.
alter table public.gym_partner_inquiries
  drop constraint if exists gym_partner_inquiries_status_check;

update public.gym_partner_inquiries
set status = 'onboarding_invited'
where status = 'approved';

alter table public.gym_partner_inquiries
  add constraint gym_partner_inquiries_status_check
  check (status in (
    'pending',
    'under_review',
    'onboarding_invited',
    'details_received',
    'profile_setup',
    'published',
    'declined',
    'closed'
  ));

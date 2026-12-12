import { demoCoaches, demoGyms, demoPrivateCoach } from './fixtures';

const trainerId = 'gymify-demo-trainer';
const coach = demoCoaches[0];
let trainerProfile = {
  user_id: trainerId, display_name: 'Demo Trainer', bio: 'I help new and returning lifters build a sustainable strength routine.', specialties: coach.specialties,
  service_areas: coach.serviceAreas, avatar_url: coach.avatarUrl, verification_status: 'approved', is_active: true,
  contact: demoPrivateCoach.contact,
  availability: [
    ...demoPrivateCoach.availability,
    { id: 'demo-slot-4', weekday: 1, starts_at: '15:00:00', ends_at: '17:00:00', timezone: 'Asia/Manila' },
  ],
  businessPlan: { tier: 'better', status: 'active', current_period_end: '2027-01-30T00:00:00.000Z' },
};
let inbox = [
  { id: 'demo-incoming-connection', trainer_id: trainerId, kind: 'connection', status: 'pending',
    requesterName: 'Sample Gym-goer', message: 'I’d like help planning a strength routine.' },
  { id: 'demo-incoming-session', trainer_id: trainerId, kind: 'session', status: 'pending',
    requesterName: 'Sample Member', message: 'Could we work on squat technique?',
    requested_start: '2027-01-04T01:00:00.000Z', requested_end: '2027-01-04T02:00:00.000Z' },
];
let trainerReviews = [{
  user_id: 'demo-review-coach', display_name: 'Sample Coach', bio: 'Strength and mobility coaching for beginners.',
  specialties: ['Strength training', 'Mobility'], service_areas: ['Naga City'], avatar_url: demoCoaches[2].avatarUrl,
  verification_status: 'pending', businessPlan: { tier: 'better', status: 'active', current_period_end: '2027-01-30T00:00:00.000Z' },
  updated_at: '2026-12-03T06:00:00.000Z',
}];
let inquiries = [{
  id: 'demo-inquiry', gym_name: 'Sample Training Studio', contact_name: 'Sample Owner', email: 'owner@example.test',
  phone: null, location: 'Naga City', status: 'pending', created_at: '2026-12-04T06:00:00.000Z',
  message: 'We’d like to list our training space and share our hours and membership options.',
}];
let gymApplications = [];
let nextGymApplicationId = 1;
let demoGymProfiles = demoGyms.map((gym) => ({ ...gym, published: true, applicationId: null, inquiryId: null }));

const ok = (data) => Response.json({ data });
const forbidden = () => Response.json({ error: { code: 'ROLE_REQUIRED', message: 'This preview requires the matching account role.' } }, { status: 403 });
const invalid = (message) => Response.json({ error: { code: 'DEMO_UNAVAILABLE', message } }, { status: 400 });

export function demoSupportResponse(path, method, body, role) {
  if (path.startsWith('/admin/')) {
    if (role !== 'admin') return forbidden();
    if (method === 'GET' && path === '/admin/trainers') return ok(trainerReviews);
    if (method === 'GET' && path === '/admin/partnership-inquiries') return ok(inquiries);
    if (method === 'GET' && path === '/admin/gyms') return ok(demoGymProfiles);
    if (method === 'GET' && path === '/admin/gym-applications') return ok(gymApplications);
    if (method === 'POST' && path === '/admin/gym-applications') {
      const values = JSON.parse(body || '{}');
      const id = `demo-gym-application-${nextGymApplicationId++}`;
      const paymentRequest = {
        id: `${id}-payment-1`, application_id: id, tier: values.tier,
        amount: values.tier === 'best' ? 2500 : 1500,
        payment_reference: values.paymentReference, status: 'pending', submitted_at: new Date().toISOString(),
      };
      gymApplications = [{
        id, inquiry_id: values.inquiryId || null, gym_name: values.gymName,
        contact_name: values.contactName, email: values.email, phone: values.phone || null,
        location: values.location, application_status: 'pending', gym_id: null,
        created_at: new Date().toISOString(), latestRequest: paymentRequest, subscription: null,
      }, ...gymApplications];
      return ok({ id });
    }
    if (method === 'POST' && path.startsWith('/admin/gym-applications/') && path.endsWith('/plan-requests')) {
      const applicationId = path.split('/')[3];
      const application = gymApplications.find((item) => item.id === applicationId);
      if (!application) return invalid('Gym application not found in this preview.');
      const values = JSON.parse(body || '{}');
      const paymentRequest = {
        id: `${applicationId}-payment-${Date.now()}`, application_id: applicationId,
        tier: values.tier, amount: values.tier === 'best' ? 2500 : 1500,
        payment_reference: values.paymentReference, status: 'pending', submitted_at: new Date().toISOString(),
      };
      application.latestRequest = paymentRequest;
      return ok({ id: paymentRequest.id });
    }
    if (method === 'PATCH' && path.startsWith('/admin/gym-plan-requests/')) {
      const requestId = path.split('/').at(-1);
      const application = gymApplications.find((item) => item.latestRequest?.id === requestId);
      if (!application) return invalid('Gym payment request not found in this preview.');
      const { status } = JSON.parse(body || '{}');
      if (!['approved', 'declined'].includes(status)) return invalid('Choose approve or decline.');
      application.latestRequest.status = status;
      if (status === 'approved') {
        application.application_status = 'approved';
        const currentEnd = application.subscription?.current_period_end;
        const periodStart = currentEnd && new Date(currentEnd) > new Date() ? new Date(currentEnd) : new Date();
        periodStart.setDate(periodStart.getDate() + 30);
        application.subscription = {
          application_id: application.id, tier: application.latestRequest.tier,
          status: 'active', current_period_end: periodStart.toISOString(),
        };
      }
      return ok({ id: requestId, status });
    }
    if (method === 'POST' && path === '/admin/gyms') {
      const values = JSON.parse(body || '{}');
      const inquiry = inquiries.find((item) => item.id === values.inquiryId);
      if (!inquiry || !['details_received', 'profile_setup'].includes(inquiry.status)
        || demoGymProfiles.some((item) => item.inquiryId === inquiry.id)) {
        return invalid('Mark the external form details received before creating the profile.');
      }
      inquiry.status = 'profile_setup';
      inquiry.reviewed_at = new Date().toISOString();
      demoGymProfiles = [...demoGymProfiles, {
        ...values, sample: false, published: false, applicationId: null, inquiryId: inquiry.id,
      }];
      return ok({ id: values.id, published: false, emailDelivery: { owner: false } });
    }
    if (method === 'PATCH' && path.startsWith('/admin/gyms/') && path.endsWith('/published')) {
      const profileId = path.split('/').at(-2);
      const profile = demoGymProfiles.find((item) => item.id === profileId);
      if (!profile || profile.sample) return invalid('This demo gym profile cannot be changed.');
      const { published } = JSON.parse(body || '{}');
      if (typeof published !== 'boolean') return invalid('Choose whether the profile should be published.');
      profile.published = published;
      if (published) {
        const inquiry = inquiries.find((item) => item.id === profile.inquiryId);
        if (inquiry) {
          inquiry.status = 'published';
          inquiry.reviewed_at = new Date().toISOString();
        }
      }
      return ok({ id: profileId, published, emailDelivery: { owner: false } });
    }
    if (method === 'PATCH') {
      const [, , resource, id] = path.split('/');
      const { status } = JSON.parse(body || '{}');
      if (resource === 'trainers' && trainerReviews.some((item) => item.user_id === id) && ['approved', 'rejected'].includes(status)) {
        trainerReviews = trainerReviews.map((item) => item.user_id === id ? { ...item, verification_status: status, updated_at: new Date().toISOString() } : item);
        return ok({});
      }
      if (resource === 'partnership-inquiries' && inquiries.some((item) => item.id === id) && ['under_review', 'onboarding_invited', 'details_received', 'profile_setup', 'published', 'declined', 'closed', 'approved'].includes(status)) {
        inquiries = inquiries.map((item) => item.id === id ? { ...item, status, reviewed_at: new Date().toISOString() } : item);
        return ok({ emailDelivery: { owner: false } });
      }
    }
    return null;
  }

  const trainerRoute = path.startsWith('/me/trainer-') && path !== '/me/trainer-requests';
  if (role !== 'trainer') return trainerRoute ? forbidden() : null;
  if (method === 'GET' && path === '/me/trainer-profile') return ok(trainerProfile);
  if (method === 'GET' && path === '/me/trainer-requests') return ok(inbox);
  if (method === 'PATCH' && path.startsWith('/me/trainer-requests/')) {
    const id = path.split('/').at(-1);
    const { status } = JSON.parse(body || '{}');
    if (!['accepted', 'declined'].includes(status) || !inbox.some((entry) => entry.id === id && entry.status === 'pending')) return null;
    inbox = inbox.map((entry) => entry.id === id ? { ...entry, status } : entry);
    return ok({});
  }
  if (method !== 'PUT') return null;
  const values = JSON.parse(body || '{}');
  if (path === '/me/trainer-profile') {
    trainerProfile = { ...trainerProfile, bio: values.bio, specialties: values.specialties,
      service_areas: values.serviceAreas, avatar_url: values.avatarUrl || null };
    return ok(trainerProfile);
  }
  if (path === '/me/trainer-contact') {
    trainerProfile = { ...trainerProfile, contact: { contact_email: values.contactEmail || null,
      contact_phone: values.contactPhone || null, contact_preference: values.contactPreference } };
    return ok({});
  }
  if (path === '/me/trainer-availability') {
    trainerProfile = { ...trainerProfile, availability: values.slots.map(({ weekday, startsAt, endsAt, timezone }, index) => ({
      id: 'slot-' + index, weekday, starts_at: startsAt, ends_at: endsAt, timezone,
    })) };
    return ok({});
  }
  return null;
}

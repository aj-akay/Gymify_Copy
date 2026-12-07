import { demoCoaches, demoPrivateCoach } from './fixtures';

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
  verification_status: 'pending', updated_at: '2026-12-03T06:00:00.000Z',
}];
let inquiries = [{
  id: 'demo-inquiry', gym_name: 'Sample Training Studio', contact_name: 'Sample Owner', email: 'owner@example.test',
  phone: null, location: 'Naga City', status: 'pending', created_at: '2026-12-04T06:00:00.000Z',
  message: 'We’d like to list our training space and share our hours and membership options.',
}];

const ok = (data) => Response.json({ data });
const forbidden = () => Response.json({ error: { code: 'ROLE_REQUIRED', message: 'This preview requires the matching account role.' } }, { status: 403 });

export function demoSupportResponse(path, method, body, role) {
  if (path.startsWith('/admin/')) {
    if (role !== 'admin') return forbidden();
    if (method === 'GET' && path === '/admin/trainers') return ok(trainerReviews);
    if (method === 'GET' && path === '/admin/partnership-inquiries') return ok(inquiries);
    if (method === 'PATCH') {
      const [, , resource, id] = path.split('/');
      const { status } = JSON.parse(body || '{}');
      if (resource === 'trainers' && trainerReviews.some((item) => item.user_id === id) && ['approved', 'rejected'].includes(status)) {
        trainerReviews = trainerReviews.map((item) => item.user_id === id ? { ...item, verification_status: status, updated_at: new Date().toISOString() } : item);
        return ok({});
      }
      if (resource === 'partnership-inquiries' && inquiries.some((item) => item.id === id) && ['under_review', 'approved', 'declined'].includes(status)) {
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

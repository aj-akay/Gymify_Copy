import forgePhoto from './photos/gym-1.jpg';
import districtPhoto from './photos/gym-2.jpg';
import everydayPhoto from './photos/gym-3.jpg';
import summitPhoto from './photos/gym-4.jpg';
import ironYardPhoto from './photos/gym-5.jpg';
import pacePhoto from './photos/gym-6.jpg';
import danePhoto from './photos/coach-1.png';
import hannaPhoto from './photos/coach-4.png';
import ajPhoto from './photos/coach-3.png';
import brunoPhoto from './photos/coach-6.png';
import francoPhoto from './photos/coach-2.png';
import novariaPhoto from './photos/coach-5.png';

// The same public response shapes used by the browser checks and the Express API.
const gymListings = [
  {
    id: 'demo-forge-fitness', name: 'Forge Fitness Club', area: 'Magsaysay Avenue',
    monthly: 1200, day: 150, category: 'Strength and conditioning', image: forgePhoto, featured: true,
    description: 'A strength-focused gym with a dedicated warm-up area and enough space for free weights and barbell training.',
    equipment: ['Free weights', 'Squat racks', 'Cable machines', 'Cardio machines'],
    amenities: ['Lockers', 'Showers', 'Parking'], hours: 'Mon–Sat 6 AM–10 PM\nSun 8 AM–6 PM',
  },
  {
    id: 'demo-district-athletics', name: 'District Athletics', area: 'Concepcion Pequeña',
    monthly: 1800, day: 250, category: 'Functional fitness', image: districtPhoto, featured: true,
    description: 'An open training floor for functional workouts, kettlebell work, and small-group conditioning.',
    equipment: ['Free weights', 'Squat racks', 'Kettlebells', 'Cardio machines'],
    amenities: ['Lockers', 'Showers', 'Air conditioning'], hours: 'Mon–Sat 5 AM–10 PM\nSun 7 AM–5 PM',
  },
  {
    id: 'demo-everyday-strength', name: 'Everyday Strength', area: 'Bagumbayan Sur',
    monthly: 800, day: 80, category: 'Neighborhood gym', image: everydayPhoto, featured: true,
    description: 'A neighborhood gym for straightforward strength training. The floor includes dumbbells, benches, and a small cardio area.',
    equipment: ['Free weights', 'Benches', 'Cardio machines'],
    amenities: ['Lockers', 'Drinking water'], hours: 'Mon–Sat 6 AM–9 PM\nSun closed',
  },
  {
    id: 'demo-summit-training', name: 'Summit Training Studio', area: 'Triangulo',
    monthly: 2200, day: 300, category: 'Small-group training', image: summitPhoto, featured: false,
    description: 'A compact studio for guided strength sessions, mobility work, and small-group circuits.',
    equipment: ['Cable machines', 'Kettlebells', 'Resistance bands'],
    amenities: ['Showers', 'Air conditioning', 'Drinking water'], hours: 'Mon–Fri 6 AM–9 PM\nSat–Sun 8 AM–5 PM',
  },
  {
    id: 'demo-iron-yard', name: 'Iron Yard Gym', area: 'San Felipe',
    monthly: 950, day: 100, category: 'Strength and conditioning', image: ironYardPhoto, featured: false,
    description: 'A classic lifting space with multiple racks, platforms, and a bench area for powerlifting and general strength work.',
    equipment: ['Free weights', 'Squat racks', 'Benches'],
    amenities: ['Parking', 'Drinking water'], hours: 'Mon–Sat 5 AM–9 PM\nSun 7 AM–12 PM',
  },
  {
    id: 'demo-pace-wellness', name: 'Pace Fitness and Wellness', area: 'Del Rosario',
    monthly: 1500, day: 200, category: 'Everyday fitness', image: pacePhoto, featured: false,
    description: 'An all-round gym with cardio and resistance equipment and a quiet area for stretching after a workout.',
    equipment: ['Cardio machines', 'Cable machines', 'Resistance bands'],
    amenities: ['Lockers', 'Air conditioning', 'Parking'], hours: 'Mon–Sat 6 AM–10 PM\nSun 8 AM–4 PM',
  },
];

export const demoGyms = gymListings.map((gym) => ({
  ...gym,
  address: 'Illustrative location near ' + gym.area + ', Naga City',
  contactUrl: null,
  sample: true,
}));

const coachListings = [
  {
    id: 'demo-dane', name: 'Coach Dane', avatarUrl: danePhoto, gym: 0,
    specialties: ['Strength training', 'Barbell technique'],
    bio: 'Dane helps new and returning lifters build a sustainable strength routine. Sessions focus on movement technique, progressive loading, and how to train confidently on your own.',
  },
  {
    id: 'demo-hanna', name: 'Coach Hanna', avatarUrl: hannaPhoto, gym: 1,
    specialties: ['Aerobic fitness', 'Circuit training'],
    bio: 'Hanna coaches paced conditioning and low-impact progressions for gym-goers working on stamina. She adapts circuits to the equipment, time, and experience you bring.',
  },
  {
    id: 'demo-aj', name: 'Coach AJ', avatarUrl: ajPhoto, gym: 2,
    specialties: ['Endurance training', 'Beginner fitness'],
    bio: 'AJ helps beginners build consistency with practical cardio and resistance sessions. Each session includes a manageable plan you can repeat between workouts.',
  },
  {
    id: 'demo-bruno', name: 'Coach Bruno', avatarUrl: brunoPhoto, gym: 3,
    specialties: ['Calisthenics', 'Mobility'],
    bio: 'Bruno breaks bodyweight skills into progressions. His sessions balance mobility, control, and strength for movements such as pull-ups and push-ups.',
  },
  {
    id: 'demo-franco', name: 'Coach Franco', avatarUrl: francoPhoto, gym: 4,
    specialties: ['Strength training', 'Powerlifting'],
    bio: 'Franco works with lifters on squat, bench, and deadlift technique. Sessions include video-free movement cues, warm-up planning, and a review of your training goals.',
  },
  {
    id: 'demo-novaria', name: 'Coach Novaria', avatarUrl: novariaPhoto, gym: 5,
    specialties: ['Aerobic fitness', 'General conditioning'],
    bio: 'Novaria builds approachable conditioning sessions for people who want more energy for everyday activities. She emphasizes gradual progress and recovery.',
  },
];

export const demoCoaches = coachListings.map(({ gym, ...coach }) => {
  const { name, area } = demoGyms[gym];
  return { ...coach, serviceAreas: [area, 'Naga City'], gyms: [{ name, area }] };
});

export const demoUser = { id: 'gymify-demo-member', name: 'Demo Gym-goer', role: 'gym_goer' };
const demoUsers = {
  gym_goer: demoUser,
  trainer: { id: 'gymify-demo-trainer', name: 'Demo Trainer', role: 'trainer' },
  gym_partner: { id: 'gymify-demo-partner', name: 'Demo Gym Partner', role: 'gym_partner' },
  admin: { id: 'gymify-demo-admin', name: 'Demo Administrator', role: 'admin' },
};
export const demoUserForRole = (role) => demoUsers[role];
export const demoSubscription = { tier: 'free', status: 'free', current_period_end: null };
export const demoConnection = { id: 'demo-accepted-connection', trainer_id: demoCoaches[0].id, kind: 'connection', status: 'accepted' };

export const demoPrivateCoach = {
  contact: { contact_preference: 'email', contact_email: 'coach.dane@example.test', contact_phone: null },
  availability: [
    { id: 'demo-slot-1', weekday: 1, starts_at: '08:00', ends_at: '11:00', timezone: 'Asia/Manila' },
    { id: 'demo-slot-2', weekday: 3, starts_at: '16:00', ends_at: '19:00', timezone: 'Asia/Manila' },
    { id: 'demo-slot-3', weekday: 6, starts_at: '09:00', ends_at: '12:00', timezone: 'Asia/Manila' },
  ],
};

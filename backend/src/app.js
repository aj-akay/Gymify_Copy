import { createClient } from '@supabase/supabase-js';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import express from 'express';
import nodemailer from 'nodemailer';

const API_PREFIX = '/api/v1';
const GYM_SELECT = `
  id,name,area,address,monthly,day,category,description,hours,image,featured,sample,contact_url,sort_order,
  tagline,programs,services,portfolio,
  gym_equipment(equipment(name)),gym_amenities(amenities(name))
`;
const BUSINESS_LIMITS = {
  free: { showcaseItems: 0, portfolio: 0, promotions: 0, analyticsDays: 0 },
  better: { showcaseItems: 5, portfolio: 3, promotions: 1, analyticsDays: 30 },
  best: { showcaseItems: 20, portfolio: 12, promotions: 3, analyticsDays: 90 },
};

class RequestError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function validUuid(value) {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required server environment variable: ${name}`);
  return value;
}

function createSupabase(key, accessToken) {
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  return createClient(requiredEnv('SUPABASE_URL'), key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: headers ? { headers } : undefined,
  });
}

function publicSupabase() {
  return createSupabase(requiredEnv('SUPABASE_ANON_KEY'));
}

function adminSupabase() {
  return createSupabase(requiredEnv('SUPABASE_SERVICE_ROLE_KEY'));
}

function userSupabase(accessToken) {
  return createSupabase(requiredEnv('SUPABASE_ANON_KEY'), accessToken);
}

function paymongoSecretKey() {
  return requiredEnv('PAYMONGO_SECRET_KEY');
}

function inquiryEmailConfig() {
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
  const gmailEnabled = Boolean(gmailUser && gmailAppPassword);
  return { apiKey, from, adminEmail, gmailUser, gmailAppPassword, gmailEnabled, enabled: gmailEnabled || Boolean(apiKey && from) };
}

async function sendInquiryEmail(to, subject, text) {
  const { apiKey, from, enabled, gmailUser, gmailAppPassword, gmailEnabled } = inquiryEmailConfig();
  if (!enabled || !to) return false;
  if (gmailEnabled) {
    const transport = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: gmailUser, pass: gmailAppPassword },
    });
    await transport.sendMail({ from: `Spotter <${gmailUser}>`, to, subject, text });
    return true;
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.message || `Email provider returned HTTP ${response.status}.`);
  }
  return true;
}

async function sendInquiryEmails(messages, logger) {
  const results = await Promise.all(messages.map(async ({ to, subject, text, label }) => {
    if (!to) return { label, sent: false };
    try {
      return { label, sent: await sendInquiryEmail(to, subject, text) };
    } catch (error) {
      logger.error?.(`Gym inquiry ${label} email failed: ${error.message}`);
      return { label, sent: false };
    }
  }));
  return Object.fromEntries(results.map(({ label, sent }) => [label, sent]));
}

const inquiryStatusCopy = {
  pending: { subject: 'We received your Spotter gym inquiry', message: 'Your gym inquiry has been received. Our team will review it and contact you with updates.' },
  under_review: { subject: 'Your Spotter gym inquiry is under review', message: 'Our team has started reviewing your gym inquiry. We will contact you when there is another update.' },
  onboarding_invited: { subject: 'Next step for your Spotter gym inquiry', message: 'We would like to move forward with your gym partnership. Our team has sent you a separate Google Form to collect the details for your gym profile. After you submit it, our admin team will prepare your profile and let you know when it is published.' },
  details_received: { subject: 'Spotter received your gym details', message: 'We have received the details for your gym profile. Our admin team will review the information and prepare your listing. We will contact you if anything needs clarification.' },
  profile_setup: { subject: 'Your Spotter gym profile is being prepared', message: 'Our admin team is preparing your gym profile from the information you submitted. We will let you know when it is published.' },
  published: { subject: 'Your gym profile is live on Spotter', message: 'Your gym profile has been published and is now available to gym-goers. You can contact Spotter if you need to request a profile change.' },
  declined: { subject: 'Update on your Spotter gym inquiry', message: 'Our team has completed its review of your gym inquiry. Please reply to this email if you would like more information or want to discuss it further.' },
  closed: { subject: 'Update on your Spotter gym inquiry', message: 'We are closing this inquiry for now. If you would still like to list your gym on Spotter, reply to this email and our team can help you continue.' },
};

async function paymongoRequest(path, { method = 'GET', body, idempotencyKey } = {}) {
  const headers = {
    Authorization: `Basic ${Buffer.from(`${paymongoSecretKey()}:`).toString('base64')}`,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const response = await fetch(`https://api.paymongo.com${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const details = payload?.errors?.map((item) => item.detail || item.code).filter(Boolean).join('; ');
    const error = new Error(details || `PayMongo returned HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

function verifyPaymongoSignature(rawBody, signatureHeader, secret, liveMode) {
  if (!signatureHeader || !Buffer.isBuffer(rawBody)) return false;
  const parts = new Map(signatureHeader.split(',').map((part) => {
    const separator = part.indexOf('=');
    return separator < 0 ? ['', ''] : [part.slice(0, separator).trim(), part.slice(separator + 1).trim()];
  }));
  const timestamp = parts.get('t');
  const signature = parts.get(liveMode ? 'li' : 'te');
  if (!timestamp || !signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody.toString('utf8')}`).digest();
  const actual = Buffer.from(signature, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function parseList(parameters, key, maxItems) {
  const values = parameters.getAll(key)
    .flatMap((value) => value.split(','))
    .map((value) => value.trim())
    .filter(Boolean);
  if (values.length > maxItems) {
    throw new RequestError(400, 'INVALID_QUERY', `Use no more than ${maxItems} ${key} values.`);
  }
  return [...new Set(values)];
}

function parseGymFilters(parameters) {
  const allowed = new Set(['q', 'budget', 'equipment', 'amenities', 'sort', 'featured', 'ids']);
  for (const key of parameters.keys()) {
    if (!allowed.has(key)) throw new RequestError(400, 'INVALID_QUERY', `Unknown query parameter: ${key}.`);
  }
  const query = parameters.get('q')?.trim() || '';
  if (query.length > 100) throw new RequestError(400, 'INVALID_QUERY', 'Search text must be 100 characters or fewer.');

  const budgetValue = parameters.get('budget');
  let budget;
  if (budgetValue !== null) {
    budget = Number(budgetValue);
    if (!budgetValue.trim() || !Number.isSafeInteger(budget) || budget < 0 || budget > 100000) {
      throw new RequestError(400, 'INVALID_QUERY', 'Budget must be a whole number between 0 and 100000.');
    }
  }

  const sort = parameters.get('sort') || 'featured';
  if (!['featured', 'low', 'high'].includes(sort)) {
    throw new RequestError(400, 'INVALID_QUERY', 'Sort must be featured, low, or high.');
  }
  const featuredValue = parameters.get('featured');
  if (featuredValue !== null && !['true', 'false'].includes(featuredValue)) {
    throw new RequestError(400, 'INVALID_QUERY', 'Featured must be true or false.');
  }
  const ids = parseList(parameters, 'ids', 100);
  if (ids.some((id) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))) {
    throw new RequestError(400, 'INVALID_QUERY', 'Gym IDs must be lowercase slugs.');
  }
  return {
    query: query.toLocaleLowerCase(),
    budget,
    equipment: parseList(parameters, 'equipment', 20),
    amenities: parseList(parameters, 'amenities', 20),
    sort,
    featured: featuredValue === null ? undefined : featuredValue === 'true',
    ids: ids.length ? ids : undefined,
  };
}

function serializeGym(row) {
  return {
    id: row.id,
    name: row.name,
    area: row.area,
    address: row.address,
    monthly: row.monthly,
    day: row.day,
    category: row.category,
    description: row.description,
    equipment: (row.gym_equipment || []).map((link) => link.equipment?.name).filter(Boolean).sort(),
    amenities: (row.gym_amenities || []).map((link) => link.amenities?.name).filter(Boolean).sort(),
    hours: row.hours,
    image: row.image,
    featured: row.featured,
    sample: row.sample,
    contactUrl: row.contact_url,
    tagline: row.tagline || '',
    programs: Array.isArray(row.programs) ? row.programs : [],
    services: Array.isArray(row.services) ? row.services : [],
    portfolio: Array.isArray(row.portfolio) ? row.portfolio : [],
    visibilityTier: row.visibilityTier || 'free',
    promotions: row.promotions || [],
  };
}

function matchesGym(gym, filters) {
  const matchesText = !filters.query
    || [gym.name, gym.area, gym.category].some((value) => value.toLocaleLowerCase().includes(filters.query));
  return matchesText
    && (filters.budget === undefined || gym.monthly <= filters.budget)
    && (filters.featured === undefined || gym.featured === filters.featured)
    && (!filters.ids || filters.ids.includes(gym.id))
    && filters.equipment.every((name) => gym.equipment.includes(name))
    && filters.amenities.every((name) => gym.amenities.includes(name));
}

function sortGyms(gyms, sort) {
  return gyms.sort((left, right) => {
    if (sort === 'low' && left.monthly !== right.monthly) return left.monthly - right.monthly;
    if (sort === 'high' && left.monthly !== right.monthly) return right.monthly - left.monthly;
    if (sort === 'featured') {
      const rank = { free: 0, better: 1, best: 2 };
      if (rank[right.visibilityTier] !== rank[left.visibilityTier]) return rank[right.visibilityTier] - rank[left.visibilityTier];
    }
    if (sort === 'featured' && left.featured !== right.featured) {
      return Number(right.featured) - Number(left.featured);
    }
    return left.sortOrder - right.sortOrder;
  });
}

function sendError(response, status, code, message) {
  response.status(status).json({ error: { code, message } });
}

function sendSupabaseError(error, response, logger, context) {
  if (error instanceof RequestError) {
    sendError(response, error.status, error.code, error.message);
    return;
  }
  logger.error(`${context}:`, error);
  sendError(response, 500, 'INTERNAL_ERROR', 'An unexpected server error occurred.');
}

function bearerToken(request) {
  const match = /^Bearer ([^\s]+)$/i.exec(request.get('authorization') || '');
  return match?.[1];
}

function validateString(value, label, maxLength, { optional = false } = {}) {
  if (optional && (value === undefined || value === null)) return '';
  if (typeof value !== 'string' || value.trim().length > maxLength || (!optional && !value.trim())) {
    throw new RequestError(400, 'INVALID_INPUT', `${label} is required and must be no more than ${maxLength} characters.`);
  }
  return value.trim();
}

function validateHttpsUrl(value, label) {
  const url = validateString(value, label, 2048);
  if (!URL.canParse(url) || new URL(url).protocol !== 'https:') {
    throw new RequestError(400, 'INVALID_INPUT', `${label} must be a valid HTTPS URL.`);
  }
  return url;
}

function validateGymAmount(value, label) {
  const amount = Number(value);
  if (value === '' || value === null || value === undefined || !Number.isSafeInteger(amount) || amount < 0 || amount > 1000000) {
    throw new RequestError(400, 'INVALID_INPUT', `${label} must be a whole number between 0 and 1,000,000.`);
  }
  return amount;
}

function validateGymList(value, label) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 30) {
    throw new RequestError(400, 'INVALID_INPUT', `${label} must contain no more than 30 items.`);
  }
  const values = value.map((item) => validateString(item, label, 60));
  return [...new Map(values.map((item) => [item.toLocaleLowerCase(), item])).values()];
}

function validateShowcase(value, label, maximum) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > maximum) {
    throw new RequestError(400, 'INVALID_INPUT', `${label} supports up to ${maximum} items on your current plan.`);
  }
  return value.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new RequestError(400, 'INVALID_INPUT', `${label} entries need a name and description.`);
    }
    return {
      name: validateString(item.name, `${label} name`, 80),
      description: validateString(item.description ?? '', `${label} description`, 300, { optional: true }),
      ...(item.price === undefined ? {} : { price: validateString(item.price, `${label} price`, 60, { optional: true }) }),
    };
  });
}

function validatePortfolio(value, maximum) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > maximum) {
    throw new RequestError(400, 'INVALID_INPUT', `Your current plan supports up to ${maximum} portfolio photos.`);
  }
  return value.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new RequestError(400, 'INVALID_INPUT', 'Portfolio entries need a photo URL and caption.');
    }
    return {
      url: validateHttpsUrl(item.url, 'Portfolio photo URL'),
      caption: validateString(item.caption ?? '', 'Portfolio caption', 120, { optional: true }),
    };
  });
}

async function activeBusinessPlan(request) {
  const { data, error } = await request.db.from('business_subscriptions')
    .select('tier,status,current_period_end,cancel_at_period_end').eq('user_id', request.profile.id).maybeSingle();
  if (error) throw error;
  const valid = data?.status === 'active' && new Date(data.current_period_end).getTime() > Date.now();
  return valid ? data : { tier: 'free', status: 'free', current_period_end: null };
}

async function enrichGymRows(rows) {
  if (!rows.length) return rows;
  const client = adminSupabase();
  const gymIds = rows.map((row) => row.id);
  const [promotionResult, applicationResult] = await Promise.all([
    client.from('business_promotions').select('id,entity_id,title,description,promo_code,starts_at,ends_at')
      .eq('entity_type', 'gym').in('entity_id', gymIds).lte('starts_at', new Date().toISOString()).gt('ends_at', new Date().toISOString()),
    client.from('gym_applications').select('id,gym_id').in('gym_id', gymIds),
  ]);
  if (promotionResult.error) throw promotionResult.error;
  if (applicationResult.error) throw applicationResult.error;
  const applicationByGymId = new Map((applicationResult.data || []).map((item) => [item.gym_id, item.id]));
  const applicationIds = [...applicationByGymId.values()];
  const gymPlanResult = applicationIds.length
    ? await client.from('gym_business_subscriptions').select('application_id,tier')
      .in('application_id', applicationIds).eq('status', 'active').gt('current_period_end', new Date().toISOString())
    : { data: [], error: null };
  if (gymPlanResult.error) throw gymPlanResult.error;
  const gymsById = new Map();
  const applicationPlans = new Map((gymPlanResult.data || []).map((plan) => [plan.application_id, plan.tier]));
  for (const row of rows) {
    const tier = applicationPlans.get(applicationByGymId.get(row.id));
    if (tier) gymsById.set(row.id, tier);
  }
  const promotions = new Map();
  for (const promo of promotionResult.data || []) {
    if (!applicationPlans.has(applicationByGymId.get(promo.entity_id))) continue;
    promotions.set(promo.entity_id, [...(promotions.get(promo.entity_id) || []), promo]);
  }
  return rows.map((row) => {
    const visibilityTier = gymsById.get(row.id) || 'free';
    return {
      ...row,
      ...(visibilityTier === 'free' ? { tagline: '', programs: [], services: [], portfolio: [] } : {}),
      visibilityTier,
      featured: row.featured || visibilityTier === 'best',
      promotions: promotions.get(row.id) || [],
    };
  });
}

async function enrichTrainerRows(rows) {
  if (!rows.length) return rows;
  const client = adminSupabase();
  const userIds = rows.map((row) => row.user_id);
  const [planResult, promotionResult] = await Promise.all([
    client.from('business_subscriptions').select('user_id,tier,current_period_end,status')
      .in('user_id', userIds).eq('status', 'active').gt('current_period_end', new Date().toISOString()),
    client.from('business_promotions').select('id,user_id,entity_id,title,description,promo_code,starts_at,ends_at')
      .eq('entity_type', 'trainer').in('entity_id', userIds).lte('starts_at', new Date().toISOString()).gt('ends_at', new Date().toISOString()),
  ]);
  if (planResult.error) throw planResult.error;
  if (promotionResult.error) throw promotionResult.error;
  const plans = new Map((planResult.data || []).map((plan) => [plan.user_id, plan.tier]));
  const promotions = new Map();
  for (const promo of promotionResult.data || []) {
    if (!plans.has(promo.user_id)) continue;
    promotions.set(promo.entity_id, [...(promotions.get(promo.entity_id) || []), promo]);
  }
  return rows.map((row) => {
    const visibilityTier = plans.get(row.user_id) || 'free';
    return {
      ...row,
      ...(visibilityTier === 'free' ? { tagline: '', programs: [], services: [], portfolio: [] } : {}),
      visibilityTier,
      promotions: promotions.get(row.user_id) || [],
    };
  });
}

function mapDatabaseError(error) {
  const message = error?.message || '';
  if (error?.code === '23505' && message.includes('gym_plan_one_pending_per_application')) {
    return new RequestError(409, 'PAYMENT_REQUEST_PENDING', 'This application already has a payment request awaiting review.');
  }
  if (error?.code === '23505' && message.includes('gyms_application_id_key')) {
    return new RequestError(409, 'PROFILE_ALREADY_LINKED', 'This gym application already has a published profile.');
  }
  if (error?.code === '23505') return new RequestError(409, 'GYM_EXISTS', 'A gym with this listing ID already exists. Choose a different listing ID.');
  if (message.includes('Gym not found')) return new RequestError(404, 'GYM_NOT_FOUND', 'No gym profile was found with this listing ID.');
  if (message.includes('Monthly trainer request limit reached')) {
    return new RequestError(429, 'REQUEST_LIMIT_REACHED', 'You have reached this month’s trainer request limit. Upgrade to Premium for up to 20 requests per month.');
  }
  if (message.includes('A connection request already exists')) {
    return new RequestError(409, 'CONNECTION_EXISTS', 'You already have a pending or accepted connection with this trainer.');
  }
  if (message.includes('Trainer connection must be accepted first')) {
    return new RequestError(403, 'CONNECTION_REQUIRED', 'Connect with this trainer before requesting a session.');
  }
  if (message.includes('Requested time is not within the trainer availability')) {
    return new RequestError(400, 'UNAVAILABLE_TIME', 'Choose a time within the trainer’s listed availability.');
  }
  if (message.includes('Request is no longer pending')) {
    return new RequestError(409, 'REQUEST_NOT_PENDING', 'This request has already been updated.');
  }
  if (message.includes('not authorized') || message.includes('Not authorized')) {
    return new RequestError(403, 'FORBIDDEN', 'You are not allowed to perform this action.');
  }
  if (message.includes('Trainer is not available')) {
    return new RequestError(404, 'TRAINER_NOT_FOUND', 'This trainer is unavailable.');
  }
  if (message.includes('Authentication required')) {
    return new RequestError(401, 'AUTH_REQUIRED', 'Please sign in to continue.');
  }
  if (message.includes('Only gym-goer accounts can contact trainers')
    || message.includes('Trainer account required')
    || message.includes('Admin access required')) {
    return new RequestError(403, 'ROLE_REQUIRED', 'Your account does not have permission to perform this action.');
  }
  if (message.includes('Session time is already booked')) {
    return new RequestError(409, 'SESSION_TIME_TAKEN', 'That session time has already been accepted for another request.');
  }
  if (message.includes('Too many inquiries')) {
    return new RequestError(429, 'INQUIRY_LIMIT_REACHED', 'Too many inquiries were submitted. Please try again later.');
  }
  if (message.includes('Invalid inquiry details') || message.includes('Consent is required')) {
    return new RequestError(400, 'INVALID_INPUT', 'Check the inquiry details and provide consent before submitting.');
  }
  if (message.includes('An active Better or Best payment is required before approving')) {
    return new RequestError(409, 'PLAN_REQUIRED', 'Verify an active Better or Best payment before approving this coach profile.');
  }
  if (message.includes('A gym inquiry with completed form details is required')) {
    return new RequestError(409, 'FORM_DETAILS_REQUIRED', 'Mark the external form details received before creating this profile.');
  }
  if (message.includes('Gym not found')) {
    return new RequestError(404, 'GYM_NOT_FOUND', 'No gym profile was found.');
  }
  if (message.includes('duplicate key value') && message.toLocaleLowerCase().includes('gyms_')) {
    return new RequestError(409, 'GYM_PROFILE_EXISTS', 'A profile already exists for this gym inquiry.');
  }
  if (message.includes('A verified, active gym application and payment are required')) {
    return new RequestError(409, 'PLAN_REQUIRED', 'Verify an active Better or Best gym payment before publishing this profile.');
  }
  if (message.includes('Gym application not found')
    || message.includes('Approved gym application not found')
    || message.includes('Eligible gym application not found')) {
    return new RequestError(404, 'APPLICATION_NOT_FOUND', 'No eligible gym application was found.');
  }
  if (message.includes('Gym plan request is no longer pending')
    || message.includes('Business plan request is no longer pending')) {
    return new RequestError(409, 'REQUEST_NOT_PENDING', 'This payment request has already been reviewed.');
  }
  if (message.includes('Gym plan request not found')) {
    return new RequestError(404, 'PAYMENT_REQUEST_NOT_FOUND', 'Gym payment request was not found.');
  }
  if (message.includes('Declined gym application cannot be approved')) {
    return new RequestError(409, 'APPLICATION_DECLINED', 'A declined gym application cannot be approved.');
  }
  if (message.includes('Only one pending') || message.includes('duplicate key value')) {
    return new RequestError(409, 'PAYMENT_REQUEST_PENDING', 'This application already has a payment request awaiting review.');
  }
  if (message.includes('Choose the Better or Best plan')
    || message.includes('Provide a valid GCash payment reference')
    || message.includes('Provide a valid gym')) {
    return new RequestError(400, 'INVALID_INPUT', 'Check the plan and payment reference details.');
  }
  if (message.includes('Availability timezone is invalid')
    || message.includes('Provide a valid weekly availability schedule')) {
    return new RequestError(400, 'INVALID_AVAILABILITY', 'Provide a valid weekly availability schedule.');
  }
  return error;
}

export function createApp({ logger = console } = {}) {
  const app = express();
  const allowedOrigins = new Set((process.env.CORS_ORIGINS || '')
    .split(',').map((origin) => origin.trim()).filter(Boolean));
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((request, response, next) => {
    const origin = request.get('Origin');
    const parsedOrigin = origin && URL.canParse(origin) ? new URL(origin) : null;
    const protocol = request.get('x-forwarded-proto')?.split(',')[0].trim() || request.protocol;
    const sameOrigin = parsedOrigin?.origin === `${protocol}://${request.get('host')}`;
    if (origin && !allowedOrigins.has(origin) && !sameOrigin) {
      sendError(response, 403, 'ORIGIN_NOT_ALLOWED', 'This origin is not allowed.');
      return;
    }
    if (origin) {
      response.set('Access-Control-Allow-Origin', origin);
      response.vary('Origin');
    }
    response.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    response.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Paymongo-Signature');
    response.set('X-Content-Type-Options', 'nosniff');
    response.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (request.method === 'OPTIONS') {
      response.sendStatus(204);
      return;
    }
    next();
  });

  app.post(`${API_PREFIX}/billing/webhook`, express.raw({ type: 'application/json', limit: '1mb' }), async (request, response) => {
    try {
      const signature = request.get('paymongo-signature');
      const secretKey = paymongoSecretKey();
      const webhookSecret = requiredEnv('PAYMONGO_WEBHOOK_SECRET');
      const liveEnvironment = secretKey.startsWith('sk_live_');
      if (!verifyPaymongoSignature(request.body, signature, webhookSecret, liveEnvironment)) {
        throw new RequestError(400, 'INVALID_SIGNATURE', 'PayMongo webhook signature is invalid.');
      }
      let event;
      try {
        event = JSON.parse(request.body.toString('utf8'));
      } catch {
        throw new RequestError(400, 'INVALID_EVENT', 'PayMongo webhook payload is invalid.');
      }
      const eventAttributes = event?.data?.attributes;
      const liveMode = eventAttributes?.livemode === true;
      if (liveMode !== liveEnvironment) {
        response.json({ received: true });
        return;
      }
      if (eventAttributes?.type !== 'checkout_session.payment.paid') {
        response.json({ received: true });
        return;
      }
      const checkoutSession = eventAttributes.data;
      const purchaseId = checkoutSession?.attributes?.reference_number;
      const checkoutSessionId = checkoutSession?.id;
      if (!event.data.id || !validUuid(purchaseId) || !checkoutSessionId) {
        throw new RequestError(400, 'INVALID_EVENT', 'PayMongo payment event is missing its purchase reference.');
      }
      const { error } = await adminSupabase().rpc('sync_paymongo_purchase', {
        p_event_id: event.data.id,
        p_purchase_id: purchaseId,
        p_checkout_session_id: checkoutSessionId,
      });
      if (error) throw error;
      response.json({ received: true });
    } catch (error) {
      if (error instanceof RequestError) {
        sendError(response, error.status, error.code, error.message);
        return;
      }
      logger.error('PayMongo webhook failed:', error);
      sendError(response, 500, 'WEBHOOK_FAILED', 'PayMongo webhook could not be processed.');
    }
  });

  app.use(express.json({ limit: '32kb' }));

  async function authenticate(request, response, next) {
    try {
      const token = bearerToken(request);
      if (!token) throw new RequestError(401, 'AUTH_REQUIRED', 'Please sign in to continue.');
      const client = userSupabase(token);
      const { data: authData, error: authError } = await client.auth.getUser(token);
      if (authError || !authData.user) throw new RequestError(401, 'AUTH_REQUIRED', 'Your session expired. Please sign in again.');
      const { data: profile, error: profileError } = await client
        .from('profiles').select('id,display_name,role').eq('id', authData.user.id).maybeSingle();
      if (profileError) throw profileError;
      if (!profile) throw new RequestError(403, 'PROFILE_NOT_READY', 'Your profile is still being set up. Please try again shortly.');
      request.authUser = authData.user;
      request.profile = profile;
      request.db = client;
      next();
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not authenticate request');
    }
  }

  app.get(`${API_PREFIX}/health`, (_request, response) => {
    response.json({ data: { status: 'ok' } });
  });

  app.post(`${API_PREFIX}/analytics/events`, async (request, response) => {
    try {
      const { entityType, entityId, eventType, visitorKey } = request.body || {};
      if (!['gym', 'trainer'].includes(entityType)
        || !['profile_view', 'contact_click'].includes(eventType)
        || !validUuid(visitorKey)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Provide a valid profile analytics event.');
      }
      const id = validateString(entityId, 'Profile ID', 120);
      const { error } = await publicSupabase().rpc('record_business_analytics_event', {
        p_entity_type: entityType, p_entity_id: id, p_event_type: eventType, p_visitor_key: visitorKey,
      });
      if (error) throw error;
      response.status(202).json({ data: {} });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not record profile analytics');
    }
  });

  app.get(`${API_PREFIX}/gyms`, async (request, response) => {
    try {
      const filters = parseGymFilters(new URL(request.originalUrl, 'http://localhost').searchParams);
      const { data, error } = await publicSupabase()
        .from('gyms')
        .select(GYM_SELECT)
        .eq('published', true)
        .order('sort_order')
        .limit(500);
      if (error) throw error;
      const enriched = await enrichGymRows(data || []);
      const gyms = enriched.map(serializeGym).filter((gym) => matchesGym(gym, filters));
      response.json({ data: sortGyms(gyms, filters.sort) });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not list gyms');
    }
  });

  app.get(`${API_PREFIX}/gyms/options`, async (_request, response) => {
    try {
      const client = publicSupabase();
      const [equipmentResult, amenitiesResult] = await Promise.all([
        client.from('equipment').select('name').order('name'),
        client.from('amenities').select('name').order('name'),
      ]);
      if (equipmentResult.error) throw equipmentResult.error;
      if (amenitiesResult.error) throw amenitiesResult.error;
      response.json({
        data: {
          equipment: equipmentResult.data.map((item) => item.name),
          amenities: amenitiesResult.data.map((item) => item.name),
        },
      });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load filter options');
    }
  });

  app.get(`${API_PREFIX}/gyms/:id`, async (request, response) => {
    try {
      const { data, error } = await publicSupabase()
        .from('gyms').select(GYM_SELECT).eq('id', request.params.id).eq('published', true).maybeSingle();
      if (error) throw error;
      if (!data) {
        sendError(response, 404, 'GYM_NOT_FOUND', 'No gym was found with that ID.');
        return;
      }
      const [enriched] = await enrichGymRows([data]);
      response.json({ data: serializeGym(enriched) });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load gym');
    }
  });

  app.get(`${API_PREFIX}/trainers`, async (request, response) => {
    try {
      const search = (request.query.q || '').toString().trim().toLocaleLowerCase();
      if (search.length > 100) throw new RequestError(400, 'INVALID_QUERY', 'Search text must be 100 characters or fewer.');
      const { data, error } = await publicSupabase()
        .from('trainer_profiles')
        .select('user_id,display_name,bio,specialties,service_areas,avatar_url,tagline,programs,services,portfolio,trainer_gym_affiliations(gym_id,gyms(name,area))')
        .eq('verification_status', 'approved')
        .eq('is_active', true)
        .order('display_name')
        .limit(200);
      if (error) throw error;
      const enriched = await enrichTrainerRows(data || []);
      const visibilityRanks = { free: 0, better: 1, best: 2 };
      const trainers = enriched.filter((trainer) => !search
        || [trainer.display_name, trainer.bio, ...trainer.specialties, ...trainer.service_areas]
          .some((value) => value.toLocaleLowerCase().includes(search)))
        .map((trainer) => ({
          id: trainer.user_id,
          name: trainer.display_name,
          bio: trainer.bio,
          specialties: trainer.specialties,
          serviceAreas: trainer.service_areas,
          avatarUrl: trainer.avatar_url,
          tagline: trainer.tagline || '',
          programs: Array.isArray(trainer.programs) ? trainer.programs : [],
          services: Array.isArray(trainer.services) ? trainer.services : [],
          portfolio: Array.isArray(trainer.portfolio) ? trainer.portfolio : [],
          visibilityTier: trainer.visibilityTier,
          promotions: trainer.promotions,
          gyms: (trainer.trainer_gym_affiliations || [])
            .map((affiliation) => affiliation.gyms).filter(Boolean),
        })).sort((left, right) => visibilityRanks[right.visibilityTier] - visibilityRanks[left.visibilityTier] || left.name.localeCompare(right.name));
      response.json({ data: trainers });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not list trainers');
    }
  });

  app.get(`${API_PREFIX}/trainers/:id`, async (request, response) => {
    try {
      const { data, error } = await publicSupabase()
        .from('trainer_profiles')
        .select('user_id,display_name,bio,specialties,service_areas,avatar_url,tagline,programs,services,portfolio,trainer_gym_affiliations(gym_id,gyms(name,area))')
        .eq('user_id', request.params.id)
        .eq('verification_status', 'approved')
        .eq('is_active', true)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        sendError(response, 404, 'TRAINER_NOT_FOUND', 'This trainer is unavailable.');
        return;
      }
      const [enriched] = await enrichTrainerRows([data]);
      response.json({ data: {
        id: enriched.user_id,
        name: enriched.display_name,
        bio: enriched.bio,
        specialties: enriched.specialties,
        serviceAreas: enriched.service_areas,
        avatarUrl: enriched.avatar_url,
        tagline: enriched.tagline || '',
        programs: Array.isArray(enriched.programs) ? enriched.programs : [],
        services: Array.isArray(enriched.services) ? enriched.services : [],
        portfolio: Array.isArray(enriched.portfolio) ? enriched.portfolio : [],
        visibilityTier: enriched.visibilityTier,
        promotions: enriched.promotions,
        gyms: (enriched.trainer_gym_affiliations || []).map((item) => item.gyms).filter(Boolean),
      } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load trainer');
    }
  });

  app.post(`${API_PREFIX}/partnership-inquiries`, async (request, response) => {
    try {
      const body = request.body || {};
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(validateString(body.email, 'Email', 254))) {
        throw new RequestError(400, 'INVALID_INPUT', 'Provide a valid email address.');
      }
      if (body.website) {
        response.status(201).json({ data: {} });
        return;
      }
      if (body.consent !== true) throw new RequestError(400, 'CONSENT_REQUIRED', 'Consent is required to submit this inquiry.');
      const inquiry = {
        gymName: validateString(body.gymName, 'Gym name', 120),
        contactName: validateString(body.contactName, 'Contact name', 80),
        email: body.email.trim().toLocaleLowerCase(),
        phone: validateString(body.phone, 'Phone', 30, { optional: true }),
        location: validateString(body.location, 'Location', 250),
        message: validateString(body.message, 'Message', 2000, { optional: true }),
      };
      const { data: inquiryId, error } = await publicSupabase().rpc('submit_gym_partner_inquiry', {
        p_gym_name: inquiry.gymName,
        p_contact_name: inquiry.contactName,
        p_email: inquiry.email,
        p_phone: inquiry.phone,
        p_location: inquiry.location,
        p_message: inquiry.message,
        p_consent: body.consent === true,
      });
      if (error) throw mapDatabaseError(error);
      const adminEmail = inquiryEmailConfig().adminEmail;
      const emailDelivery = await sendInquiryEmails([
        {
          label: 'owner', to: inquiry.email, subject: inquiryStatusCopy.pending.subject,
          text: `Hello ${inquiry.contactName},\n\n${inquiryStatusCopy.pending.message}\n\nGym: ${inquiry.gymName}\nReference: ${inquiryId || 'submitted'}\n\nSpotter`,
        },
        {
          label: 'admin', to: adminEmail, subject: `New gym partnership inquiry: ${inquiry.gymName}`,
          text: `A new gym partnership inquiry was submitted.\n\nGym: ${inquiry.gymName}\nContact: ${inquiry.contactName}\nEmail: ${inquiry.email}\nPhone: ${inquiry.phone || 'Not provided'}\nLocation: ${inquiry.location}\nMessage: ${inquiry.message || 'No message provided.'}\nReference: ${inquiryId || 'submitted'}\n\nReview it in the Spotter admin dashboard.`,
        },
      ], logger);
      response.status(201).json({ data: { id: inquiryId, emailDelivery } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not submit partnership inquiry');
    }
  });

  app.use(`${API_PREFIX}/me`, authenticate);
  app.use(`${API_PREFIX}/billing`, authenticate);
  app.use(`${API_PREFIX}/admin`, authenticate);

  app.get(`${API_PREFIX}/admin/gyms`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      const client = adminSupabase();
      const gyms = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await client.from('gyms')
          .select(`${GYM_SELECT},published,application_id,inquiry_id`)
          .order('sort_order')
          .order('id')
          .range(offset, offset + pageSize - 1);
        if (error) throw error;
        gyms.push(...(data || []));
        if ((data || []).length < pageSize) break;
      }
      response.json({ data: gyms.map((gym) => ({
        ...serializeGym(gym),
        published: gym.published,
        applicationId: gym.application_id,
        inquiryId: gym.inquiry_id,
      })) });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not list admin gym profiles');
    }
  });

  app.get(`${API_PREFIX}/admin/gym-applications`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      const client = adminSupabase();
      const [applicationsResult, paymentRequestsResult, subscriptionsResult] = await Promise.all([
        client.from('gym_applications')
          .select('id,inquiry_id,gym_name,contact_name,email,phone,location,application_status,gym_id,created_at,reviewed_at')
          .order('created_at', { ascending: false }).limit(200),
        client.from('gym_plan_requests')
          .select('id,application_id,tier,amount,payment_reference,status,submitted_at,reviewed_at')
          .order('submitted_at', { ascending: false }).limit(500),
        client.from('gym_business_subscriptions')
          .select('application_id,tier,status,current_period_end')
          .order('current_period_end', { ascending: false }),
      ]);
      if (applicationsResult.error) throw applicationsResult.error;
      if (paymentRequestsResult.error) throw paymentRequestsResult.error;
      if (subscriptionsResult.error) throw subscriptionsResult.error;
      const latestRequests = new Map();
      for (const paymentRequest of paymentRequestsResult.data || []) {
        if (!latestRequests.has(paymentRequest.application_id)) latestRequests.set(paymentRequest.application_id, paymentRequest);
      }
      const subscriptions = new Map((subscriptionsResult.data || []).map((item) => [item.application_id, item]));
      response.json({ data: (applicationsResult.data || []).map((item) => ({
        ...item,
        latestRequest: latestRequests.get(item.id) || null,
        subscription: subscriptions.get(item.id) || null,
      })) });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load gym applications');
    }
  });

  app.post(`${API_PREFIX}/admin/gym-applications`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      const body = request.body || {};
      const email = validateString(body.email, 'Email', 254).toLocaleLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Provide a valid email address.');
      }
      const tier = body.tier;
      if (!['better', 'best'].includes(tier)) throw new RequestError(400, 'INVALID_INPUT', 'Choose the Better or Best plan.');
      const paymentReference = validateString(body.paymentReference, 'GCash reference number', 100);
      if (paymentReference.length < 4) throw new RequestError(400, 'INVALID_INPUT', 'Provide a valid GCash reference number.');
      const inquiryId = body.inquiryId || null;
      if (inquiryId && !validUuid(inquiryId)) throw new RequestError(400, 'INVALID_INQUIRY_ID', 'Inquiry ID is invalid.');
      const { data, error } = await request.db.rpc('admin_create_gym_application', {
        p_gym_name: validateString(body.gymName, 'Gym name', 120),
        p_contact_name: validateString(body.contactName, 'Contact name', 80),
        p_email: email,
        p_phone: validateString(body.phone || '', 'Phone', 30, { optional: true }),
        p_location: validateString(body.location, 'Location', 250),
        p_tier: tier,
        p_payment_reference: paymentReference,
        p_inquiry_id: inquiryId,
      });
      if (error) throw mapDatabaseError(error);
      response.status(201).json({ data: { id: data } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not record gym application');
    }
  });

  app.post(`${API_PREFIX}/admin/gym-applications/:id/plan-requests`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      if (!validUuid(request.params.id)) throw new RequestError(400, 'INVALID_APPLICATION_ID', 'Gym application ID is invalid.');
      const tier = request.body?.tier;
      if (!['better', 'best'].includes(tier)) throw new RequestError(400, 'INVALID_INPUT', 'Choose the Better or Best plan.');
      const paymentReference = validateString(request.body?.paymentReference, 'GCash reference number', 100);
      if (paymentReference.length < 4) throw new RequestError(400, 'INVALID_INPUT', 'Provide a valid GCash reference number.');
      const { data, error } = await request.db.rpc('admin_submit_gym_plan_request', {
        p_application_id: request.params.id,
        p_tier: tier,
        p_payment_reference: paymentReference,
      });
      if (error) throw mapDatabaseError(error);
      response.status(201).json({ data: { id: data } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not record gym plan payment');
    }
  });

  app.patch(`${API_PREFIX}/admin/gym-plan-requests/:id`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      if (!validUuid(request.params.id)) throw new RequestError(400, 'INVALID_REQUEST_ID', 'Gym payment request ID is invalid.');
      const decision = request.body?.status;
      if (!['approved', 'declined'].includes(decision)) throw new RequestError(400, 'INVALID_INPUT', 'Choose approve or decline.');
      const { error } = await request.db.rpc('admin_review_gym_plan_request', {
        p_request_id: request.params.id, p_decision: decision,
      });
      if (error) throw mapDatabaseError(error);
      response.json({ data: { id: request.params.id, status: decision } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not review gym plan payment');
    }
  });

  app.post(`${API_PREFIX}/admin/gyms`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      const body = request.body || {};
      if (!validUuid(body.inquiryId)) throw new RequestError(400, 'INVALID_INQUIRY_ID', 'Choose an inquiry with the external form details received.');
      const { data: inquiry, error: inquiryLookupError } = await adminSupabase()
        .from('gym_partner_inquiries')
        .select('id,gym_name,contact_name,email,status')
        .eq('id', body.inquiryId)
        .maybeSingle();
      if (inquiryLookupError) throw inquiryLookupError;
      if (!inquiry) throw new RequestError(404, 'INQUIRY_NOT_FOUND', 'No gym inquiry was found.');
      const id = validateString(body.id, 'Listing ID', 120);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Listing ID must use lowercase letters, numbers, and hyphens.');
      }
      const contactUrl = body.contactUrl ? validateHttpsUrl(body.contactUrl, 'Contact URL') : null;
      const { data, error } = await request.db.rpc('admin_create_gym', {
        p_id: id,
        p_name: validateString(body.name, 'Gym name', 120),
        p_area: validateString(body.area, 'Area', 120),
        p_address: validateString(body.address, 'Address', 250),
        p_monthly: validateGymAmount(body.monthly, 'Monthly rate'),
        p_day: validateGymAmount(body.day, 'Day pass rate'),
        p_category: validateString(body.category, 'Category', 80),
        p_description: validateString(body.description ?? '', 'Description', 4000, { optional: true }),
        p_hours: validateString(body.hours ?? '', 'Hours', 250, { optional: true }),
        p_image: validateHttpsUrl(body.image, 'Image URL'),
        p_contact_url: contactUrl,
        p_equipment: validateGymList(body.equipment, 'Equipment'),
        p_amenities: validateGymList(body.amenities, 'Amenities'),
        p_inquiry_id: body.inquiryId,
      });
      if (error) throw mapDatabaseError(error);
      const emailDelivery = inquiry.status === 'profile_setup'
        ? { owner: false, alreadyNotified: true }
        : await sendInquiryEmails([{
          label: 'owner', to: inquiry.email, subject: inquiryStatusCopy.profile_setup.subject,
          text: `Hello ${inquiry.contact_name},\n\n${inquiryStatusCopy.profile_setup.message}\n\nGym: ${inquiry.gym_name}\nReference: ${inquiry.id}\n\nSpotter`,
        }], logger);
      response.status(201).json({ data: { id: data, published: false, emailDelivery } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not create gym listing');
    }
  });

  app.patch(`${API_PREFIX}/admin/gyms/:id/published`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      const id = validateString(request.params.id, 'Listing ID', 120);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Listing ID must use lowercase letters, numbers, and hyphens.');
      }
      if (typeof request.body?.published !== 'boolean') {
        throw new RequestError(400, 'INVALID_INPUT', 'Choose whether the gym profile should be published.');
      }
      const client = adminSupabase();
      const { data: gym, error: gymError } = await client.from('gyms')
        .select('id,name,inquiry_id,application_id,published').eq('id', id).maybeSingle();
      if (gymError) throw gymError;
      if (!gym) throw new RequestError(404, 'GYM_NOT_FOUND', 'No gym profile was found.');
      const { data: previouslyPublished, error } = await request.db.rpc('admin_set_gym_published', {
        p_gym_id: id,
        p_published: request.body.published,
      });
      if (error) throw mapDatabaseError(error);

      let emailDelivery = { owner: false };
      if (request.body.published && !previouslyPublished) {
        let owner;
        if (gym.inquiry_id) {
          const { data, error: inquiryError } = await client.from('gym_partner_inquiries')
            .select('id,gym_name,contact_name,email').eq('id', gym.inquiry_id).maybeSingle();
          if (inquiryError) logger.error?.(`Gym "${id}" published but owner details could not be loaded: ${inquiryError.message}`);
          owner = data;
        } else if (gym.application_id) {
          const { data, error: applicationError } = await client.from('gym_applications')
            .select('gym_name,contact_name,email').eq('id', gym.application_id).maybeSingle();
          if (applicationError) logger.error?.(`Gym "${id}" published but owner details could not be loaded: ${applicationError.message}`);
          owner = data;
        }
        if (owner) {
          emailDelivery = await sendInquiryEmails([{
            label: 'owner', to: owner.email, subject: inquiryStatusCopy.published.subject,
            text: `Hello ${owner.contact_name},\n\n${inquiryStatusCopy.published.message}\n\nGym: ${owner.gym_name || gym.name}\nReference: ${gym.id}\n\nSpotter`,
          }], logger);
        }
      }
      response.json({ data: { id, published: request.body.published, emailDelivery } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not update gym publication');
    }
  });

  app.put(`${API_PREFIX}/admin/gyms/:id`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      const id = validateString(request.params.id, 'Listing ID', 120);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Listing ID must use lowercase letters, numbers, and hyphens.');
      }
      const body = request.body || {};
      const contactUrl = body.contactUrl ? validateHttpsUrl(body.contactUrl, 'Contact URL') : null;
      const { data, error } = await request.db.rpc('admin_update_gym', {
        p_gym_id: id,
        p_name: validateString(body.name, 'Gym name', 120),
        p_area: validateString(body.area, 'Area', 120),
        p_address: validateString(body.address, 'Address', 250),
        p_monthly: validateGymAmount(body.monthly, 'Monthly rate'),
        p_day: validateGymAmount(body.day, 'Day pass rate'),
        p_category: validateString(body.category, 'Category', 80),
        p_description: validateString(body.description ?? '', 'Description', 4000, { optional: true }),
        p_hours: validateString(body.hours ?? '', 'Hours', 250, { optional: true }),
        p_image: validateHttpsUrl(body.image, 'Image URL'),
        p_contact_url: contactUrl,
        p_equipment: validateGymList(body.equipment, 'Equipment'),
        p_amenities: validateGymList(body.amenities, 'Amenities'),
      });
      if (error) throw mapDatabaseError(error);
      response.json({ data: { id: data, updated: true } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not update gym listing');
    }
  });

  app.get(`${API_PREFIX}/me/business-plan`, async (request, response) => {
    try {
      if (request.profile.role !== 'trainer') throw new RequestError(403, 'ROLE_REQUIRED', 'Coach account required.');
      const [plan, requestResult] = await Promise.all([
        activeBusinessPlan(request),
        request.db.from('business_plan_requests').select('id,tier,amount,payment_reference,status,submitted_at')
          .eq('user_id', request.profile.id).order('submitted_at', { ascending: false }).limit(1),
      ]);
      if (requestResult.error) throw requestResult.error;
      response.json({ data: { plan, latestRequest: requestResult.data?.[0] || null } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load business plan');
    }
  });

  app.post(`${API_PREFIX}/me/business-plan-requests`, async (request, response) => {
    try {
      if (request.profile.role !== 'trainer') throw new RequestError(403, 'ROLE_REQUIRED', 'Coach account required.');
      const tier = request.body?.tier;
      if (!['better', 'best'].includes(tier)) throw new RequestError(400, 'INVALID_INPUT', 'Choose the Better or Best plan.');
      const paymentReference = validateString(request.body?.paymentReference, 'GCash reference number', 100);
      const { data: requestId, error } = await request.db.rpc('submit_business_plan_request', {
        p_tier: tier, p_payment_reference: paymentReference,
      });
      if (error) throw mapDatabaseError(error);
      const adminEmail = inquiryEmailConfig().adminEmail;
      const emailDelivery = await sendInquiryEmails([{
        label: 'admin', to: adminEmail, subject: `Business plan payment to review: ${tier}`,
        text: `A Spotter business plan payment is waiting for review.\n\nAccount: ${request.profile.display_name}\nPlan: ${tier}\nGCash reference: ${paymentReference}\nRequest: ${requestId}\n\nReview it in the admin dashboard.`,
      }], logger);
      response.status(201).json({ data: { id: requestId, emailDelivery } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not submit business plan payment');
    }
  });

  app.get(`${API_PREFIX}/me/business-promotions`, async (request, response) => {
    try {
      if (request.profile.role !== 'trainer') throw new RequestError(403, 'ROLE_REQUIRED', 'Coach account required.');
      const { data, error } = await adminSupabase().from('business_promotions')
        .select('id,entity_type,entity_id,title,description,promo_code,starts_at,ends_at,created_at')
        .eq('user_id', request.profile.id).order('starts_at', { ascending: false }).limit(30);
      if (error) throw error;
      response.json({ data: data || [] });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load promotions');
    }
  });

  app.post(`${API_PREFIX}/me/business-promotions`, async (request, response) => {
    try {
      if (request.profile.role !== 'trainer') throw new RequestError(403, 'ROLE_REQUIRED', 'Coach account required.');
      const plan = await activeBusinessPlan(request);
      const limits = BUSINESS_LIMITS[plan.tier] || BUSINESS_LIMITS.free;
      if (!limits.promotions) throw new RequestError(403, 'PLAN_REQUIRED', 'Upgrade to Better to publish a promotion.');
      const body = request.body || {};
      const entityType = 'trainer';
      const entityId = request.profile.id;
      const title = validateString(body.title, 'Promotion title', 80);
      const description = validateString(body.description, 'Promotion details', 300);
      const promoCode = body.promoCode ? validateString(body.promoCode, 'Promo code', 40) : null;
      const startsAt = body.startsAt ? new Date(body.startsAt) : new Date();
      const endsAt = new Date(body.endsAt);
      if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || endsAt <= startsAt
        || endsAt.getTime() - startsAt.getTime() > 31 * 24 * 60 * 60 * 1000) {
        throw new RequestError(400, 'INVALID_INPUT', 'Promotions must have a valid start and run no longer than 31 days.');
      }
      const client = adminSupabase();
      const { count, error: countError } = await client.from('business_promotions').select('id', { count: 'exact', head: true })
        .eq('user_id', request.profile.id).gt('ends_at', new Date().toISOString());
      if (countError) throw countError;
      if ((count || 0) >= limits.promotions) throw new RequestError(409, 'PROMOTION_LIMIT', `Your ${plan.tier} plan allows ${limits.promotions} active or scheduled promotion(s).`);
      const { data, error } = await client.from('business_promotions').insert({
        user_id: request.profile.id, entity_type: entityType, entity_id: entityId,
        title, description, promo_code: promoCode, starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString(),
      }).select('id,entity_type,entity_id,title,description,promo_code,starts_at,ends_at').single();
      if (error) throw error;
      response.status(201).json({ data });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not create promotion');
    }
  });

  app.delete(`${API_PREFIX}/me/business-promotions/:id`, async (request, response) => {
    try {
      if (request.profile.role !== 'trainer') throw new RequestError(403, 'ROLE_REQUIRED', 'Coach account required.');
      if (!validUuid(request.params.id)) throw new RequestError(400, 'INVALID_INPUT', 'Promotion ID is invalid.');
      const { error } = await adminSupabase().from('business_promotions').delete()
        .eq('id', request.params.id).eq('user_id', request.profile.id);
      if (error) throw error;
      response.json({ data: {} });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not remove promotion');
    }
  });

  app.get(`${API_PREFIX}/me/business-analytics`, async (request, response) => {
    try {
      if (request.profile.role !== 'trainer') throw new RequestError(403, 'ROLE_REQUIRED', 'Coach account required.');
      const plan = await activeBusinessPlan(request);
      const limits = BUSINESS_LIMITS[plan.tier] || BUSINESS_LIMITS.free;
      if (!limits.analyticsDays) throw new RequestError(403, 'PLAN_REQUIRED', 'Upgrade to Better to view profile analytics.');
      const entityType = request.query.entityType?.toString();
      const entityId = request.query.entityId?.toString();
      if (entityType !== 'trainer' || entityId !== request.profile.id) {
        throw new RequestError(403, 'FORBIDDEN', 'You can only view your own coach analytics.');
      }
      const days = limits.analyticsDays;
      const today = new Date();
      const start = new Date(today.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
      const previousStart = new Date(today.getTime() - days * 2 * 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await adminSupabase().from('business_analytics_events')
        .select('event_type,occurred_at').eq('entity_type', entityType).eq('entity_id', entityId)
        .gte('occurred_at', previousStart).order('occurred_at');
      if (error) throw error;
      const split = new Date(start).getTime();
      const currentEvents = (data || []).filter((event) => new Date(event.occurred_at).getTime() >= split);
      const previousEvents = (data || []).filter((event) => new Date(event.occurred_at).getTime() < split);
      const countEvents = (events, type) => events.filter((event) => event.event_type === type).length;
      const daily = {};
      for (const event of currentEvents) {
        const day = event.occurred_at.slice(0, 10);
        daily[day] ||= { date: day, views: 0, contactClicks: 0 };
        if (event.event_type === 'profile_view') daily[day].views += 1;
        if (event.event_type === 'contact_click') daily[day].contactClicks += 1;
      }
      response.json({ data: {
        tier: plan.tier, periodDays: days,
        views: countEvents(currentEvents, 'profile_view'),
        contactClicks: countEvents(currentEvents, 'contact_click'),
        previousViews: countEvents(previousEvents, 'profile_view'),
        previousContactClicks: countEvents(previousEvents, 'contact_click'),
        contactRate: currentEvents.length ? Math.round(countEvents(currentEvents, 'contact_click') / Math.max(1, countEvents(currentEvents, 'profile_view')) * 1000) / 10 : 0,
        daily: plan.tier === 'best' ? Object.values(daily).sort((a, b) => a.date.localeCompare(b.date)) : [],
      } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load business analytics');
    }
  });

  app.get(`${API_PREFIX}/admin/business-plan-requests`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      const { data, error } = await request.db.from('business_plan_requests')
        .select('id,user_id,tier,amount,payment_reference,status,submitted_at,reviewed_at')
        .order('submitted_at', { ascending: false }).limit(200);
      if (error) throw error;
      const userIds = [...new Set((data || []).map((item) => item.user_id))];
      const { data: profiles, error: profilesError } = userIds.length
        ? await adminSupabase().from('profiles').select('id,display_name').in('id', userIds)
        : { data: [], error: null };
      if (profilesError) throw profilesError;
      const names = new Map((profiles || []).map((item) => [item.id, item.display_name]));
      const requests = await Promise.all((data || []).map(async (item) => {
        const { data: account } = await adminSupabase().auth.admin.getUserById(item.user_id);
        return { ...item, email: account?.user?.email || null, display_name: names.get(item.user_id) || 'Business account' };
      }));
      response.json({ data: requests });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load business plan requests');
    }
  });

  app.get(`${API_PREFIX}/admin/business-subscriptions`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      const { data, error } = await adminSupabase().from('business_subscriptions')
        .select('user_id,tier,status,current_period_end,cancel_at_period_end,profiles(display_name)')
        .eq('status', 'active').gt('current_period_end', new Date().toISOString())
        .order('current_period_end', { ascending: true }).limit(500);
      if (error) throw error;
      const subscriptions = await Promise.all((data || []).map(async (item) => {
        const { data: account } = await adminSupabase().auth.admin.getUserById(item.user_id);
        return { ...item, display_name: item.profiles?.display_name || 'Business account', email: account?.user?.email || null };
      }));
      response.json({ data: subscriptions });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load business subscriptions');
    }
  });

  app.patch(`${API_PREFIX}/admin/business-subscriptions/:userId`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      if (!validUuid(request.params.userId)) throw new RequestError(400, 'INVALID_USER_ID', 'Business account ID is invalid.');
      const action = request.body?.action;
      if (!['cancel_at_period_end', 'resume'].includes(action)) throw new RequestError(400, 'INVALID_INPUT', 'Choose cancel or resume.');
      const { error } = await request.db.rpc('admin_set_business_subscription_cancellation', {
        p_user_id: request.params.userId, p_cancel: action === 'cancel_at_period_end',
      });
      if (error) throw mapDatabaseError(error);
      const { data: subscription, error: subscriptionError } = await adminSupabase().from('business_subscriptions')
        .select('tier,current_period_end,cancel_at_period_end').eq('user_id', request.params.userId).single();
      if (subscriptionError) throw subscriptionError;
      const { data: account } = await adminSupabase().auth.admin.getUserById(request.params.userId);
      const endingDate = new Date(subscription.current_period_end).toLocaleDateString('en-PH', { dateStyle: 'long', timeZone: 'Asia/Manila' });
      const emailDelivery = account?.user?.email ? await sendInquiryEmails([{
        label: 'owner', to: account.user.email,
        subject: action === 'resume' ? 'Your Spotter plan cancellation was reversed' : 'Your Spotter plan is set to end',
        text: action === 'resume'
          ? `Your scheduled cancellation was reversed. Your ${subscription.tier} Spotter plan remains active through ${endingDate}.\n\nSpotter`
          : `Your ${subscription.tier} Spotter plan remains active through ${endingDate} and will not renew after that date. You can contact Spotter if you believe this was a mistake.\n\nSpotter`,
      }], logger) : { owner: false };
      response.json({ data: { ...subscription, emailDelivery: emailDelivery.owner || false } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not update business subscription');
    }
  });

  app.patch(`${API_PREFIX}/admin/business-plan-requests/:id`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      if (!validUuid(request.params.id)) throw new RequestError(400, 'INVALID_REQUEST_ID', 'Plan request ID is invalid.');
      const decision = request.body?.status;
      if (!['approved', 'declined'].includes(decision)) throw new RequestError(400, 'INVALID_INPUT', 'Choose approve or decline.');
      const { data: previous, error: lookupError } = await request.db.from('business_plan_requests')
        .select('id,user_id,tier,amount,payment_reference,status').eq('id', request.params.id).maybeSingle();
      if (lookupError) throw lookupError;
      if (!previous) throw new RequestError(404, 'PLAN_REQUEST_NOT_FOUND', 'Plan request was not found.');
      const { error } = await request.db.rpc('review_business_plan_request', {
        p_request_id: request.params.id, p_decision: decision,
      });
      if (error) throw mapDatabaseError(error);
      const { data: updatedSubscription } = decision === 'approved'
        ? await adminSupabase().from('business_subscriptions').select('current_period_end').eq('user_id', previous.user_id).maybeSingle()
        : { data: null };
      const { data: userResult } = await adminSupabase().auth.admin.getUserById(previous.user_id);
      const email = userResult?.user?.email;
      const paidThrough = updatedSubscription?.current_period_end
        ? new Date(updatedSubscription.current_period_end).toLocaleDateString('en-PH', { dateStyle: 'long', timeZone: 'Asia/Manila' })
        : null;
      const result = await sendInquiryEmails(email ? [{
        label: 'owner', to: email,
        subject: decision === 'approved' ? 'Your Spotter business plan is active' : 'Update on your Spotter business plan payment',
        text: decision === 'approved'
          ? `Hello,\n\nYour ${previous.tier} Spotter business plan is active through ${paidThrough || 'the next 30 days'}. Your enhanced profile, analytics, and promotion features are now available.\n\nSpotter`
          : `Your Spotter ${previous.tier} plan payment could not be verified. Please contact Spotter support with reference ${previous.payment_reference}.\n\nSpotter`,
      }] : [], logger);
      response.json({ data: { id: previous.id, status: decision, emailDelivery: result.owner || false } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not review business plan payment');
    }
  });

  app.get(`${API_PREFIX}/admin/trainers`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      const { data, error } = await adminSupabase().from('trainer_profiles')
        .select('user_id,display_name,bio,specialties,service_areas,avatar_url,verification_status,is_active,updated_at')
        .order('updated_at', { ascending: false }).limit(300);
      if (error) throw error;
      const trainerIds = (data || []).map((trainer) => trainer.user_id);
      const planResult = trainerIds.length
        ? await adminSupabase().from('business_subscriptions')
          .select('user_id,tier,current_period_end,status')
          .in('user_id', trainerIds).eq('status', 'active').gt('current_period_end', new Date().toISOString())
        : { data: [], error: null };
      if (planResult.error) throw planResult.error;
      const plans = new Map((planResult.data || []).map((plan) => [plan.user_id, plan]));
      response.json({ data: (data || []).map((trainer) => ({
        ...trainer,
        businessPlan: plans.get(trainer.user_id) || null,
      })) });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load trainer reviews');
    }
  });

  app.patch(`${API_PREFIX}/admin/trainers/:id`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      if (!validUuid(request.params.id)) throw new RequestError(400, 'INVALID_TRAINER_ID', 'Trainer ID is invalid.');
      const status = request.body?.status;
      if (!['approved', 'rejected'].includes(status)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Trainer review status must be approved or rejected.');
      }
      const { error } = await request.db.rpc('admin_review_trainer_profile', {
        p_user_id: request.params.id, p_decision: status,
      });
      if (error) throw mapDatabaseError(error);
      const { data, error: profileError } = await adminSupabase().from('trainer_profiles')
        .select('user_id,display_name,verification_status,updated_at')
        .eq('user_id', request.params.id).maybeSingle();
      if (profileError) throw profileError;
      if (!data) throw new RequestError(404, 'TRAINER_NOT_FOUND', 'No trainer profile was found.');
      response.json({ data });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not update trainer review');
    }
  });

  app.get(`${API_PREFIX}/admin/partnership-inquiries`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      const { data, error } = await request.db.from('gym_partner_inquiries')
        .select('id,gym_name,contact_name,email,phone,location,message,status,reviewed_at,created_at')
        .order('created_at', { ascending: false }).limit(200);
      if (error) throw error;
      response.json({ data });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load partnership inquiries');
    }
  });

  app.patch(`${API_PREFIX}/admin/partnership-inquiries/:id`, async (request, response) => {
    try {
      if (request.profile.role !== 'admin') throw new RequestError(403, 'ROLE_REQUIRED', 'Admin account required.');
      if (!validUuid(request.params.id)) throw new RequestError(400, 'INVALID_INQUIRY_ID', 'Inquiry ID is invalid.');
      const status = request.body?.status;
      if (!['pending', 'under_review', 'onboarding_invited', 'details_received', 'profile_setup', 'declined', 'closed'].includes(status)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Choose a valid gym inquiry workflow status.');
      }
      const { data: previous, error: lookupError } = await request.db.from('gym_partner_inquiries')
        .select('id,gym_name,contact_name,email,status').eq('id', request.params.id).maybeSingle();
      if (lookupError) throw lookupError;
      if (!previous) throw new RequestError(404, 'INQUIRY_NOT_FOUND', 'No partnership inquiry was found.');
      const { data, error } = await request.db.from('gym_partner_inquiries')
        .update({ status, reviewed_at: status === 'pending' ? null : new Date().toISOString() })
        .eq('id', request.params.id)
        .select('id,status,reviewed_at').single();
      if (error) throw error;
      const emailDelivery = previous.status === status ? { owner: false } : await sendInquiryEmails([{
        label: 'owner', to: previous.email, subject: inquiryStatusCopy[status].subject,
        text: `Hello ${previous.contact_name},\n\n${inquiryStatusCopy[status].message}\n\nGym: ${previous.gym_name}\nReference: ${previous.id}\n\nSpotter`,
      }], logger);
      response.json({ data: { ...data, emailDelivery } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not update partnership inquiry');
    }
  });

  app.get(`${API_PREFIX}/me`, async (request, response) => {
    try {
      const { data: subscription, error } = await request.db
        .from('subscriptions').select('tier,status,current_period_end').eq('user_id', request.profile.id).maybeSingle();
      if (error) throw error;
      const membership = subscription;
      const premiumCurrent = membership?.tier === 'premium'
        && membership.status === 'active'
        && membership.current_period_end
        && new Date(membership.current_period_end).getTime() > Date.now();
      response.json({ data: {
        user: {
          id: request.profile.id,
          name: request.profile.display_name,
          email: request.authUser.email,
          role: request.profile.role,
        },
        subscription: premiumCurrent
          ? membership
          : { tier: 'free', status: 'free', current_period_end: null },
      } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load account');
    }
  });

  app.get(`${API_PREFIX}/me/saved-gyms`, async (request, response) => {
    try {
      const { data, error } = await request.db.from('saved_gyms').select('gym_id').order('created_at');
      if (error) throw error;
      response.json({ data: { gymIds: data.map((item) => item.gym_id) } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load saved gyms');
    }
  });

  app.put(`${API_PREFIX}/me/saved-gyms/:gymId`, async (request, response) => {
    try {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(request.params.gymId)) {
        throw new RequestError(400, 'INVALID_GYM_ID', 'Gym ID is invalid.');
      }
      const { error } = await request.db.from('saved_gyms')
        .upsert({ user_id: request.profile.id, gym_id: request.params.gymId }, { onConflict: 'user_id,gym_id', ignoreDuplicates: true });
      if (error?.code === '23503') throw new RequestError(404, 'GYM_NOT_FOUND', 'No gym was found with that ID.');
      if (error) throw error;
      response.json({ data: {} });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not save gym');
    }
  });

  app.delete(`${API_PREFIX}/me/saved-gyms/:gymId`, async (request, response) => {
    try {
      const { error } = await request.db.from('saved_gyms')
        .delete().eq('user_id', request.profile.id).eq('gym_id', request.params.gymId);
      if (error) throw error;
      response.json({ data: {} });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not remove saved gym');
    }
  });

  app.get(`${API_PREFIX}/me/trainer-profile`, async (request, response) => {
    try {
      if (request.profile.role !== 'trainer') throw new RequestError(403, 'ROLE_REQUIRED', 'Trainer account required.');
      const [profileResult, contactResult, availabilityResult] = await Promise.all([
        request.db.from('trainer_profiles')
          .select('user_id,display_name,bio,specialties,service_areas,avatar_url,verification_status,is_active,tagline,programs,services,portfolio')
          .eq('user_id', request.profile.id).maybeSingle(),
        request.db.from('trainer_private').select('contact_email,contact_phone,contact_preference')
          .eq('user_id', request.profile.id).maybeSingle(),
        request.db.from('trainer_availability').select('id,weekday,starts_at,ends_at,timezone')
          .eq('trainer_id', request.profile.id).order('weekday').order('starts_at'),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (contactResult.error) throw contactResult.error;
      if (availabilityResult.error) throw availabilityResult.error;
      const plan = await activeBusinessPlan(request);
      response.json({ data: {
        ...profileResult.data,
        contact: contactResult.data,
        availability: availabilityResult.data,
        businessPlan: plan,
      } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load trainer profile');
    }
  });

  app.put(`${API_PREFIX}/me/trainer-profile`, async (request, response) => {
    try {
      if (request.profile.role !== 'trainer') throw new RequestError(403, 'ROLE_REQUIRED', 'Trainer account required.');
      const body = request.body || {};
      const bio = validateString(body.bio, 'Bio', 2000, { optional: true });
      const specialties = body.specialties;
      const serviceAreas = body.serviceAreas;
      if (!Array.isArray(specialties) || specialties.length > 20 || specialties.some((item) => typeof item !== 'string' || item.trim().length > 60)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Provide up to 20 valid specialties.');
      }
      if (!Array.isArray(serviceAreas) || serviceAreas.length > 20 || serviceAreas.some((item) => typeof item !== 'string' || item.trim().length > 80)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Provide up to 20 valid service areas.');
      }
      const hasEnhanced = ['tagline', 'programs', 'services', 'portfolio'].some((key) => Object.hasOwn(body, key));
      const plan = hasEnhanced ? await activeBusinessPlan(request) : { tier: 'free' };
      const limits = BUSINESS_LIMITS[plan.tier] || BUSINESS_LIMITS.free;
      if (hasEnhanced && plan.tier === 'free') {
        throw new RequestError(403, 'PLAN_REQUIRED', 'Upgrade to Better to edit enhanced profile content.');
      }
      const patch = {
        bio,
        specialties: [...new Set(specialties.map((item) => item.trim()).filter(Boolean))],
        service_areas: [...new Set(serviceAreas.map((item) => item.trim()).filter(Boolean))],
        avatar_url: body.avatarUrl ? validateHttpsUrl(body.avatarUrl, 'Avatar URL') : null,
      };
      if (Object.hasOwn(body, 'tagline')) patch.tagline = validateString(body.tagline, 'Tagline', 180, { optional: true });
      if (Object.hasOwn(body, 'programs')) patch.programs = validateShowcase(body.programs, 'Programs', limits.showcaseItems);
      if (Object.hasOwn(body, 'services')) patch.services = validateShowcase(body.services, 'Services', limits.showcaseItems);
      if (Object.hasOwn(body, 'portfolio')) patch.portfolio = validatePortfolio(body.portfolio, limits.portfolio);
      const { data, error } = await request.db.from('trainer_profiles')
        .update(patch).eq('user_id', request.profile.id)
        .select('user_id,display_name,bio,specialties,service_areas,avatar_url,verification_status,tagline,programs,services,portfolio').single();
      if (error) throw error;
      response.json({ data });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not update trainer profile');
    }
  });

  app.put(`${API_PREFIX}/me/trainer-contact`, async (request, response) => {
    try {
      if (request.profile.role !== 'trainer') throw new RequestError(403, 'ROLE_REQUIRED', 'Trainer account required.');
      const body = request.body || {};
      if (!['email', 'phone', 'either'].includes(body.contactPreference)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Choose a valid contact preference.');
      }
      const contactEmail = body.contactEmail ? validateString(body.contactEmail, 'Email', 254) : null;
      const contactPhone = body.contactPhone ? validateString(body.contactPhone, 'Phone', 30) : null;
      if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Provide a valid contact email address.');
      }
      if ((body.contactPreference === 'email' && !contactEmail)
        || (body.contactPreference === 'phone' && !contactPhone)
        || (body.contactPreference === 'either' && !contactEmail && !contactPhone)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Provide contact details matching your contact preference.');
      }
      const { error } = await request.db.from('trainer_private').upsert({
        user_id: request.profile.id,
        contact_email: contactEmail,
        contact_phone: contactPhone,
        contact_preference: body.contactPreference,
      });
      if (error) throw error;
      response.json({ data: {} });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not update trainer contact');
    }
  });

  app.put(`${API_PREFIX}/me/trainer-availability`, async (request, response) => {
    try {
      if (request.profile.role !== 'trainer') throw new RequestError(403, 'ROLE_REQUIRED', 'Trainer account required.');
      const slots = request.body?.slots;
      if (!Array.isArray(slots) || slots.length > 42) {
        throw new RequestError(400, 'INVALID_INPUT', 'Provide up to 42 availability slots.');
      }
      const uniqueSlots = new Set();
      for (const slot of slots) {
        if (!Number.isInteger(slot?.weekday) || slot.weekday < 0 || slot.weekday > 6
          || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(slot.startsAt)
          || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(slot.endsAt)
          || slot.endsAt <= slot.startsAt
          || (slot.timezone || 'Asia/Manila') !== 'Asia/Manila') {
          throw new RequestError(400, 'INVALID_AVAILABILITY', 'Use valid same-day weekly time slots in Asia/Manila.');
        }
        const key = `${slot.weekday}:${slot.startsAt}:${slot.endsAt}`;
        if (uniqueSlots.has(key)) throw new RequestError(400, 'INVALID_AVAILABILITY', 'Availability slots cannot be duplicated.');
        uniqueSlots.add(key);
      }
      const { error } = await request.db.rpc('replace_trainer_availability', { p_slots: slots });
      if (error) throw mapDatabaseError(error);
      response.json({ data: {} });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not update trainer availability');
    }
  });

  app.use(`${API_PREFIX}/trainers`, authenticate);

  app.get(`${API_PREFIX}/trainers/:id/private`, async (request, response) => {
    try {
      if (!validUuid(request.params.id)) throw new RequestError(400, 'INVALID_TRAINER_ID', 'Trainer ID is invalid.');
      const client = request.db;
      const isTrainer = request.authUser.id === request.params.id;
      if (!isTrainer) {
        const { data: connection, error } = await client.from('trainer_requests').select('id')
          .eq('trainer_id', request.params.id).eq('requester_id', request.authUser.id)
          .eq('kind', 'connection').eq('status', 'accepted').maybeSingle();
        if (error) throw error;
        if (!connection) throw new RequestError(403, 'CONNECTION_REQUIRED', 'The trainer must accept your connection request first.');
      }
      const [contactResult, availabilityResult] = await Promise.all([
        client.from('trainer_private').select('contact_email,contact_phone,contact_preference')
          .eq('user_id', request.params.id).maybeSingle(),
        client.from('trainer_availability').select('weekday,starts_at,ends_at,timezone')
          .eq('trainer_id', request.params.id).order('weekday').order('starts_at'),
      ]);
      if (contactResult.error) throw contactResult.error;
      if (availabilityResult.error) throw availabilityResult.error;
      response.json({ data: { contact: contactResult.data, availability: availabilityResult.data } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load private trainer details');
    }
  });

  app.post(`${API_PREFIX}/trainers/:id/requests`, async (request, response) => {
    try {
      if (!validUuid(request.params.id)) throw new RequestError(400, 'INVALID_TRAINER_ID', 'Trainer ID is invalid.');
      const client = request.db;
      const body = request.body || {};
      if (!['connection', 'session'].includes(body.kind)) throw new RequestError(400, 'INVALID_INPUT', 'Request type is invalid.');
      const message = validateString(body.message || '', 'Message', 1000, { optional: true });
      let requestedStart = null;
      let requestedEnd = null;
      if (body.kind === 'session') {
        const start = Date.parse(body.requestedStart);
        const end = Date.parse(body.requestedEnd);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
          throw new RequestError(400, 'INVALID_INPUT', 'Choose a valid session start and end time.');
        }
        requestedStart = new Date(start).toISOString();
        requestedEnd = new Date(end).toISOString();
      }
      const { data, error } = await client.rpc('submit_trainer_request', {
        p_trainer_id: request.params.id,
        p_kind: body.kind,
        p_message: message,
        p_requested_start: requestedStart,
        p_requested_end: requestedEnd,
      });
      if (error) throw mapDatabaseError(error);
      response.status(201).json({ data: { requestId: data } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not create trainer request');
    }
  });

  app.get(`${API_PREFIX}/me/trainer-requests`, async (request, response) => {
    try {
      const { data, error } = await request.db.from('trainer_requests')
        .select('id,requester_id,trainer_id,kind,status,message,requested_start,requested_end,created_at')
        .order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      const trainerIds = [...new Set(data.map((item) => item.trainer_id))];
      const requesterIds = [...new Set(data.map((item) => item.requester_id))];
      const allIds = [...new Set([...trainerIds, ...requesterIds])];
      const { data: profiles, error: profilesError } = allIds.length
        ? await request.db.from('profiles').select('id,display_name').in('id', allIds)
        : { data: [], error: null };
      if (profilesError) throw profilesError;
      const names = new Map((profiles || []).map((profile) => [profile.id, profile.display_name]));
      response.json({ data: data.map((item) => ({
        ...item,
        trainerName: names.get(item.trainer_id) || null,
        requesterName: names.get(item.requester_id) || null,
      })) });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not load trainer requests');
    }
  });

  app.patch(`${API_PREFIX}/me/trainer-requests/:id`, async (request, response) => {
    try {
      if (!validUuid(request.params.id)) throw new RequestError(400, 'INVALID_REQUEST_ID', 'Request ID is invalid.');
      if (!['accepted', 'declined', 'cancelled'].includes(request.body?.status)) {
        throw new RequestError(400, 'INVALID_INPUT', 'Request status is invalid.');
      }
      const { error } = await request.db.rpc('set_trainer_request_status', {
        p_request_id: request.params.id,
        p_status: request.body.status,
      });
      if (error) throw mapDatabaseError(error);
      response.json({ data: {} });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not update trainer request');
    }
  });

  app.post(`${API_PREFIX}/billing/checkout`, async (request, response) => {
    try {
      if (request.profile.role !== 'gym_goer') throw new RequestError(403, 'ROLE_REQUIRED', 'A gym-goer account is required for Premium.');
      const admin = adminSupabase();
      const purchaseId = randomUUID();
      const { error: purchaseError } = await admin.from('paymongo_purchases').insert({
        id: purchaseId,
        user_id: request.profile.id,
        status: 'pending',
      });
      if (purchaseError) throw purchaseError;

      const baseUrl = requiredEnv('APP_BASE_URL').replace(/\/+$/, '');
      let checkout;
      try {
        checkout = await paymongoRequest('/v2/checkout_sessions', {
          method: 'POST',
          idempotencyKey: `gymify-premium-${purchaseId}`,
          body: { data: { attributes: {
            line_items: [{ currency: 'PHP', amount: 17500, name: 'Spotter Premium · 30 days', quantity: 1 }],
            payment_method_types: ['gcash', 'card', 'paymaya', 'qrph'],
            success_url: `${baseUrl}/plans?checkout=success`,
            cancel_url: `${baseUrl}/plans?checkout=cancelled`,
            reference_number: purchaseId,
            send_email_receipt: true,
            metadata: { user_id: request.profile.id, purchase_id: purchaseId },
          } } },
        });
      } catch (providerError) {
        logger.error('PayMongo checkout creation failed:', providerError);
        throw new RequestError(502, 'PAYMENT_CHECKOUT_FAILED', 'PayMongo could not start checkout. Check that your PayMongo account and payment methods are enabled, then try again.');
      }
      const checkoutSession = checkout?.data;
      const checkoutUrl = checkoutSession?.attributes?.checkout_url;
      if (!checkoutSession?.id || !checkoutUrl || !URL.canParse(checkoutUrl)
        || new URL(checkoutUrl).hostname !== 'checkout.paymongo.com') {
        throw new RequestError(502, 'INVALID_CHECKOUT_RESPONSE', 'PayMongo returned an invalid checkout link. Please try again.');
      }
      const { error: updateError } = await admin.from('paymongo_purchases')
        .update({ checkout_session_id: checkoutSession.id })
        .eq('id', purchaseId);
      if (updateError) throw updateError;
      response.json({ data: { url: checkoutUrl } });
    } catch (error) {
      sendSupabaseError(error, response, logger, 'Could not start Premium checkout');
    }
  });
  app.use((request, response) => {
    if (request.method === 'GET') {
      sendError(response, 404, 'NOT_FOUND', 'The requested API route was not found.');
      return;
    }
    response.set('Allow', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    sendError(response, 405, 'METHOD_NOT_ALLOWED', 'The requested method is not supported for this route.');
  });

  app.use((error, _request, response, _next) => {
    sendSupabaseError(error, response, logger, 'Unhandled API error');
  });

  return app;
}

export default createApp();

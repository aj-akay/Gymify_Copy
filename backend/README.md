# Spotter API

The Express API serves gym/trainer discovery and authenticated account workflows. It runs locally on Node.js 20.19+ and deploys as the `gymify-backend` Vercel service from `backend/src/app.js`. Production data/auth are in Supabase Postgres; PayMongo handles Spotter Premium payments. The API does not use SQLite.

## Local setup

From the repository root:

```powershell
Copy-Item backend/.env.example backend/.env
corepack pnpm install
corepack pnpm dev
```

Set Supabase values in `backend/.env`; set the browser-visible Supabase URL and anon key in root `.env.local`. `pnpm dev` starts the API on port 4000 and Vite on port 5173. For API tests, run `pnpm backend:test`. Tests use Node's built-in runner and do not require external service credentials.

## Environment

| Variable | Where | Purpose |
|---|---|---|
| `PORT` | Server | Local Express port (defaults to `4000`) |
| `CORS_ORIGINS` | Server | Comma-separated exact browser origins for a separately hosted frontend |
| `SUPABASE_URL` | Server | Supabase project URL |
| `SUPABASE_ANON_KEY` | Server | Supabase public anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Privileged webhook/database work; never expose to a browser |
| `PAYMONGO_SECRET_KEY` | Server only | PayMongo test or live API access |
| `PAYMONGO_WEBHOOK_SECRET` | Server only | Verifies PayMongo webhook signatures |
| `APP_BASE_URL` | Server | Public app URL for PayMongo checkout return URLs |
| `RESEND_API_KEY` | Server only | Resend API key for gym inquiry, setup, publication, and admin notification emails |
| `RESEND_FROM_EMAIL` | Server only | Sender address on a domain verified in Resend |
| `ADMIN_NOTIFICATION_EMAIL` | Server only | Inbox notified when a gym owner submits an inquiry; may be Gmail |
| `VITE_SUPABASE_URL` | Frontend build | Public Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Frontend build | Public Supabase anon/publishable key; RLS must protect all data |
| `VITE_API_BASE_URL` | Frontend build | Leave unset for same-origin Vercel; set to `/api/v1` API origin for other hosts |
| `VITE_INQUIRY_API_ENABLED` | Frontend build | Set to `true` only after inquiry storage and review flow are configured |

Use the root `.env.example` and `backend/.env.example` as templates. Never commit `.env` files or put the service-role key or PayMongo secrets in a `VITE_` variable. The browser anon key is public by design.

## Routes

Base path: `/api/v1`. Success responses are `{ "data": ... }`; errors are non-2xx `{ "error": { "code": "...", "message": "..." } }`.

### Public

- `GET /health`
- `GET /gyms`, `GET /gyms/options`, `GET /gyms/:id`
- `GET /trainers`, `GET /trainers/:id` (approved, active profiles with an active Better/Best plan only)
- `POST /partnership-inquiries` (validated, consent required, spam honeypot and database rate cap)

### Authenticated

- `GET /me` (profile and subscription status)
- `GET /me/saved-gyms`, `PUT /me/saved-gyms/:gymId`, `DELETE /me/saved-gyms/:gymId`
- `GET /me/trainer-profile`, `PUT /me/trainer-profile`, `PUT /me/trainer-contact`, `PUT /me/trainer-availability` (trainer role)
- `GET /trainers/:id/private` (trainer or gym-goer with accepted connection)
- `POST /trainers/:id/requests` (gym-goer role; transactional monthly quota and availability checks)
- `GET /me/trainer-requests`, `PATCH /me/trainer-requests/:id`
- `POST /billing/checkout` (gym-goer role; one-time 30-day Premium purchase)
- `GET /admin/trainers`, `PATCH /admin/trainers/:id` (admin role; review trainer profiles)
- `GET /admin/partnership-inquiries`, `PATCH /admin/partnership-inquiries/:id` (admin role; inquiry stages and owner updates)
- `GET /admin/gyms`, `POST /admin/gyms`, `PUT /admin/gyms/:id`, `PATCH /admin/gyms/:id/published` (admin role; create a private draft, edit it, publish or hide it)

`POST /billing/webhook` accepts signed PayMongo `checkout_session.payment.paid` events. The Vercel function disables automatic body parsing so the signature is verified against the original body. Webhook events are deduplicated; a confirmed payment grants 30 days, and early renewals extend from the current expiry.

Gym owners do not have Spotter accounts. Admins use the inquiry record after the external Google Form is completed; no form response integration is implemented. New gym profiles are private drafts and become visible only after an administrator publishes them. Coach profile drafts are free, while public coach listings require an active verified Better/Best plan. Seeded `sample` gyms remain visible for demo purposes.

## Data/security model

The initial Supabase migration is [`../supabase/migrations/20261106000000_initial_schema.sql`](../supabase/migrations/20261106000000_initial_schema.sql). Apply all migrations in timestamp order, including [`../supabase/migrations/20261213000000_paid_business_listings.sql`](../supabase/migrations/20261213000000_paid_business_listings.sql) and [`../supabase/migrations/20261214000000_simplified_gym_listing_workflow.sql`](../supabase/migrations/20261214000000_simplified_gym_listing_workflow.sql). The latter makes gym listings free and visible only when an admin publishes them. The PayMongo Premium migration is [`../supabase/migrations/20261118000000_paymongo_premium_checkout.sql`](../supabase/migrations/20261118000000_paymongo_premium_checkout.sql).

Gym inquiry and owner status emails use Resend's HTTP API. Configure the email environment variables above; Resend requires `RESEND_FROM_EMAIL` to use a verified sending domain. The admin recipient can be a Gmail inbox. Each inquiry is stored before attempting email delivery, so a mail provider outage does not lose the inquiry. API responses report whether each email was sent, and the inquiry form/admin dashboard show a message when delivery is unavailable.

RLS is enabled on public-schema tables; application calls use the user's Supabase access token and rely on database policies. The service-role client is used for PayMongo checkout/webhook processing and admin-only trainer review actions after the caller's role is checked. Trainer request quota is serialized per requester and capped at 5/month for Free or 20/month for current Premium access. Session requests require an accepted connection and listed availability; a trainer cannot accept overlapping session times. Private contact and availability are visible only to the trainer and accepted connections.

The initial gym seed data is fictional and marked `sample=true`; it remains visible for preview and must not be presented as real businesses. Real gym listings require a completed external form and explicit admin publication. Trainer profiles require an active verified Better/Best plan and administrator approval before discovery. Free gym inquiries do not create accounts or listings.

## Tests and deployment

```sh
corepack pnpm backend:test
corepack pnpm build
```

For production, deploy from the repository root to Vercel so the API and frontend share an origin. The root [`vercel.json`](../vercel.json) routes `/api/*` to the backend service and all other paths to the Vite frontend. Apply the Supabase migrations, configure the environment variables above, and register the PayMongo webhook. GitHub Pages requires a separate hosted API and is not recommended for account recovery or billing. See the root [deployment guide](../README.md) for setup, approval operations, and launch checks.

# Spotter

Spotter is a gym and trainer discovery app for Naga City, Philippines. The production architecture uses a React/Vite frontend and Express API on Vercel, Supabase for Postgres and authentication, and PayMongo for Spotter's optional Premium purchases. Gym listings in the initial migration are illustrative samples, not verified businesses.

## Source layout

- `src/features/` contains feature-owned pages, components, context, and data for auth, gyms, trainers, partners, and membership.
- `src/shared/components/` contains UI shared across features.
- `src/services/` contains API clients; `src/lib/` contains external-service setup.
- `src/App.jsx` wires the routes and providers; `src/main.jsx` and `src/styles.css` are the frontend entry point and global styles.
- `backend/src/` contains the Express app, server entry point, and backend data.

## Local development

Requirements: Node.js 20.19 or newer and pnpm 9.15.9. On Windows, use the `.cmd` shims in PowerShell. If `pnpm.cmd` is unavailable, run `npm.cmd install --global pnpm@9.15.9`.

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
pnpm.cmd install --frozen-lockfile
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env`. Keep service-role, PayMongo, and Resend secrets on the server. For same-origin development, leave `VITE_API_BASE_URL` blank. Start both services with `pnpm.cmd dev`. The frontend runs at `http://localhost:5173` and the API at `http://localhost:4000`.

Useful commands:

```powershell
pnpm.cmd build
pnpm.cmd exec node scripts/check-frontend.mjs
pnpm.cmd backend:test
```

## Development demo

To preview the frontend without Supabase or Express, add `VITE_DEMO_MODE=true` to the Git-ignored `.env.development.local` at the repo root. Start or restart Vite from PowerShell:

```powershell
pnpm.cmd dev:frontend
```

Open `http://localhost:5173`. Look for the **Development demo** banner. The preview starts signed in as a simulated gym-goer. Use the account menu to sign out, or **Use demo account** to sign back in. Explore, directories, profiles, filters, sorting, favorites, and comparisons use local sample listings. Coach Dane has a simulated accepted connection for previewing private contact and weekly availability. New coach requests stay in memory until reload. Demo gym saves and coach favorites use separate browser storage, while comparison selections reset on reload. Payments and live inquiries are unavailable in this preview.

Use **Preview account screens** or **Reset demo onboarding** in the account menu to review the auth forms and intro. The demo account can be signed out to check the guest experience. Use sample values in demo forms. The preview does not send verification or recovery emails or change real passwords.

Use **Preview role** in the account menu to inspect the trainer or administrator dashboard, or switch back to a gym-goer. Trainer edits and admin review updates affect only the current demo session. Demo photo uploads, payments, and email delivery are disabled.

To return to real services, remove the flag or set it to `false` and restart Vite. The flag defaults to off and is ignored by production builds. The preview never activates in response to an API failure.

## Set up Supabase

1. Create a Supabase project and keep its database password in a password manager.
2. In **SQL Editor**, run [`supabase/migrations/20261106000000_initial_schema.sql`](./supabase/migrations/20261106000000_initial_schema.sql). It creates the schema, Row Level Security policies, signup trigger, RPCs, and six sample gyms. For future schema changes, add a new migration rather than editing an already-applied migration.
   Apply [the trainer avatar storage migration](./supabase/migrations/20261117000000_trainer_avatar_storage.sql) to enable profile photo uploads.
3. To enable Premium payments, also run [`supabase/migrations/20261118000000_paymongo_premium_checkout.sql`](./supabase/migrations/20261118000000_paymongo_premium_checkout.sql).
4. Run [`supabase/migrations/20261119000000_gym_inquiry_review_status.sql`](./supabase/migrations/20261119000000_gym_inquiry_review_status.sql) to enable the `under_review` status for gym-owner inquiries.
5. Apply the remaining migrations in timestamp order, including [`supabase/migrations/20261213000000_paid_business_listings.sql`](./supabase/migrations/20261213000000_paid_business_listings.sql) and [`supabase/migrations/20261214000000_simplified_gym_listing_workflow.sql`](./supabase/migrations/20261214000000_simplified_gym_listing_workflow.sql). Coach listings require verified paid plans; gym listings use the free inquiry, draft, and publish workflow.
6. In **Authentication → URL Configuration**, set the Site URL to your production app and add the exact local and production callback URLs, including `/login` and `/reset-password`.
7. Copy the project URL and public anon key to `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Put the project URL, anon key, and service-role key in the server environment as `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. The service-role key bypasses RLS; it must never use a `VITE_` variable or be exposed to a browser.
8. Seeded gyms are fictional demo listings and remain visible for preview purposes. Do not represent them as real businesses. Real gym profiles are created from completed external forms, saved as private drafts, and shown in the app only after an admin publishes them.

## Set up PayMongo Premium

Spotter Premium is a one-time **₱175 purchase for 30 days**. It does not auto-renew; customers can renew manually, including early (extra days are added to the current expiry). Hosted Checkout offers GCash, cards, Maya, and QR Ph when those methods are enabled on the PayMongo account. Configure the server with `PAYMONGO_SECRET_KEY` and `PAYMONGO_WEBHOOK_SECRET`; use test-mode values during development.

Run [`supabase/migrations/20261118000000_paymongo_premium_checkout.sql`](./supabase/migrations/20261118000000_paymongo_premium_checkout.sql) in Supabase SQL Editor after the initial schema. Register a PayMongo test webhook at `https://YOUR-APP-DOMAIN/api/v1/billing/webhook` for `checkout_session.payment.paid`, then copy that endpoint's signing secret to `PAYMONGO_WEBHOOK_SECRET`. The webhook is the source of truth for activating or extending Premium; returning from checkout alone never grants access. Test with PayMongo test keys and the webhook test event before using live keys.

## Deploy the app to Vercel

1. Import this repository into Vercel and leave the project root at the repository root. Keep the framework preset and build settings managed by [`vercel.json`](./vercel.json): the frontend uses Vite and `dist`, and the Express API is a separate service. Do not set a project-level build command or output directory.
2. Add these environment variables to Vercel:

   **Browser-visible configuration** (the Supabase anon key is public; database RLS is mandatory):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_INQUIRY_API_ENABLED=true`

   **Server-only configuration**:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `PAYMONGO_SECRET_KEY`
   - `PAYMONGO_WEBHOOK_SECRET`
   - `APP_BASE_URL` (the exact public Vercel origin, with no trailing slash)
   - `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `ADMIN_NOTIFICATION_EMAIL` (inquiry receipt, review updates, and admin alerts)

   Leave `VITE_API_BASE_URL` unset for Vercel; the frontend calls `/api/v1` on the same origin, which Vercel routes to the backend service. Never add server-only keys as `VITE_` variables.
3. Add your production domain and local callback URLs in Supabase Auth URL Configuration. Register separate PayMongo test and live webhook endpoints when each environment is ready.
4. Deploy. Verify `/api/v1/health`, gym discovery, signup/email verification, saved gyms, trainer requests, inquiry submission, and PayMongo test checkout/webhook before inviting customers.

Vercel deploys the frontend and API together, but it does not create/configure the Supabase or PayMongo projects for you. The service is not live or production-ready until those external services, secrets, auth email settings, verified listings, and operational review are configured.

## Approvals and launch operations

- Free gym partnership inquiries are stored privately. Admins respond by email and send the external Google Form themselves; there is no Google Forms integration. After the form is completed, mark its details received, create a private draft from **Admin → Gym profiles**, then publish it when ready. The owner is emailed when profile setup starts and when the listing is published. Gym owners do not need Spotter accounts or a paid plan.
- To enable these emails, configure the server-only `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `ADMIN_NOTIFICATION_EMAIL` variables. Resend requires a sender address on a domain verified in Resend; the admin inbox can be a Gmail address. Email delivery is optional during local development, and the form will say when email is not configured. Never put these values in a `VITE_` variable.
- Coaches can draft a profile for free on Good. Better (₱1,500/month) or Best (₱2,500/month) payment must be verified before an admin can approve and list the profile. A listing is hidden when its paid period expires.
- Trainer approvals and gym partnership inquiries are managed in the admin dashboard at `/admin`. Its notification bar refreshes pending counts every minute while open; keep admin access tightly restricted.
- To bootstrap the first admin, create and verify your own account, then run this in the Supabase SQL Editor as project owner, replacing the email:

  ```sql
  update public.profiles
  set role = 'admin'
  where id = (
    select id from auth.users where lower(email) = lower('you@example.com')
  );
  ```
- Trainer accounts and profiles start unapproved. Verify qualifications and identity out-of-band before setting `trainer_profiles.verification_status` to `approved` in the Supabase dashboard. Only then do they appear in public discovery.
- Trainers and gym-goers arrange gym membership and trainer-session payments directly. Spotter collects only for its 30-day Premium app pass. Contact details and trainer availability are private until a connection is accepted.
- Establish privacy/retention, support, incident response, and account deletion procedures before collecting real customer data. Use a paid Supabase plan with backups/PITR appropriate to the business, test restores, monitor PayMongo webhook failures, and review database access regularly.

The current Premium quota is 5 combined trainer connection/session requests per month on Free and 20 on Premium. Gym browsing is free. The service does not collect gym or trainer fees.

## GitHub Pages (static alternative)

GitHub Pages does not run the API and is not the recommended deployment for account, password-recovery, and billing workflows. If you use it for the static discovery experience, deploy a separately hosted API and set GitHub Actions repository **Variables** `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`; set `VITE_INQUIRY_API_ENABLED` to `true` only when the API and database are configured. Configure the hosted API's `CORS_ORIGINS` for the Pages origin. Keep every service-role and PayMongo key on the server.

The repository includes a Render Blueprint as an alternative API host. Configure its required secrets and public app URL in Render before deployment. For password recovery and payment return URLs, use Vercel rather than GitHub Pages.

## Further reference

- [API and database notes](./backend/README.md)
- [Deployment environment variables](./.env.example) and [server environment variables](./backend/.env.example)
- [GitHub Pages workflow](./.github/workflows/deploy-pages.yml)

### Styling

Search `CUSTOMIZE SPACING HERE` in `src/styles.css` for the page gutter, page spacing, card padding, panel padding, field padding, and form gap variables.

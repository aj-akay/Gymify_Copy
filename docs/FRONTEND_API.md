# Frontend/API integration

The frontend uses the same-origin `/api/v1` API by default. Local Vite development proxies it to `localhost:4000`; Vercel routes it to the Express function in `api/[...path].js`. For a separate static frontend, set `VITE_API_BASE_URL` to the hosted API base URL ending in `/api/v1` and configure the API's exact `CORS_ORIGINS`.

The frontend Supabase client uses only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. It signs users in and retains the Supabase session. `memberRequest` sends that session as a bearer token; the API verifies it and runs database queries under the user's RLS policies. Never expose `SUPABASE_SERVICE_ROLE_KEY`, `PAYMONGO_SECRET_KEY`, or `PAYMONGO_WEBHOOK_SECRET` in frontend build variables.

## Feature behavior

- Gym discovery is public for fictional sample listings and real listings with an approved application and active verified Better/Best plan. Trainer profiles are public only when approved and backed by an active verified Better/Best plan.
- Gym and coach comparison require a signed-in account. Up to three of each can be compared per app session. Selected comparisons reset on reload.
- Saved gyms persist in Supabase. Coach favorites are temporarily stored in browser local storage under the signed-in account ID. They are available only in the same browser profile and origin, and clearing site data removes them. They are not synchronized to Supabase or other devices. If browser storage is blocked, changes are available only in memory.
- Trainer signup creates a private draft profile. Good is free but does not publish it; an active verified Better/Best plan and administrator approval are both required for public discovery. Contact details and weekly availability are private until an accepted connection.
- Free gym-goer accounts can create 5 combined trainer connection/session requests per month. Active Premium users can create 20. Session requests require an accepted connection and fit the trainer's available schedule.
- Free gym partnership inquiries are public and consent-based. An inquiry does not create an account or a listing. Gym onboarding uses an external form managed outside Spotter; administrators manually record the application and payment reference, verify the Better/Best plan, and create the listing. Gym owners can browse and inquire for free and do not need Spotter accounts. Fictional sample listings remain visible for demonstration.
- Premium billing is for the Spotter app plan only: a one-time ₱175 purchase grants 30 days and does not auto-renew. PayMongo Hosted Checkout offers GCash, cards, Maya, and QR Ph when enabled for the merchant account. Gym memberships and trainer-session payments are arranged directly with the providers.

## Configuration and verification

Copy `.env.example` to `.env.local` and `backend/.env.example` to `backend/.env`. Account services require the browser Supabase URL/key and a correctly configured server API. Inquiry submissions remain in preview mode until `VITE_INQUIRY_API_ENABLED=true` is set at build time.

## Frontend handover

The redesign covers desktop and mobile Explore, gym and coach discovery and profiles, gym and coach comparison, saved gyms, browser-local coach favorites, onboarding, email authentication, Plans, trainer scheduling and requests, and the admin review interfaces. [Windows setup and demo instructions](../README.md#local-development) are in the README.

Google and Apple sign-in are unavailable until the providers are configured and integrated. Gym availability and coach ratings, session pricing, and separate qualifications are not supplied by the public API. Sample gym records are fictional demo data and may remain in production for preview; do not present them as real businesses.

### Staging integration checklist

1. Apply all Supabase migrations in timestamp order, including trainer avatar storage and paid business listing enforcement. Set the public and server environment variables, allow the exact app origin, and verify `/api/v1/health`. Confirm production never falls back to demo data when the API fails.
2. Exercise gym-goer and trainer signup, verification and recovery email delivery, callback URLs, sign-in return paths, sign-out, and role restrictions for guest, gym-goer, trainer, and administrator accounts.
3. Verify search and filtering with live listings, save and unsave gyms across reloads, and check the comparison limit. Check trainer approval, photo uploads, multiple intervals on the same day, and contact and schedule visibility before and after connection acceptance. Verify quota, availability, and session overlap enforcement.
4. Enable the inquiry API only in an environment intended to receive submissions. Check consent validation, inquiry status transitions, manual external-form application entry, payment verification, gym profile creation, coach plan gating, trainer approval persistence, and Resend delivery.
5. Use PayMongo test mode to exercise checkout, cancellation, the return page, signed webhook confirmation and retries, and activation or extension of Premium. Verify the plan changes after server confirmation.

See the root [README](../README.md) for deployment steps and [backend reference](../backend/README.md) for the routes and data model.

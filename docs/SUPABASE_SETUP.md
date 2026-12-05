# Milaan POS — Supabase setup

Milaan POS uses Supabase for two separate responsibilities:

- **Supabase Auth** proves who the user is and manages access/refresh tokens.
- **Milaan application tables** decide which restaurant, branch, role,
  permissions and subscription that identity can use.

Restaurant owners and Milaan platform operators therefore use the same secure
identity provider, but they enter separate dashboards and pass separate access
checks. An `OWNER` is not automatically a platform admin.

## 1. Create the Supabase project

Create a project in the preferred India/Asia region. In **Project Settings →
API**, copy:

1. Project URL → `SUPABASE_URL`
2. Publishable key (or legacy anon key) → `SUPABASE_PUBLISHABLE_KEY`
3. Secret key (`sb_secret_...`) → `SUPABASE_SECRET_KEY`
4. Create a **public** Storage bucket named `restaurant-assets`, or set
   `SUPABASE_STORAGE_BUCKET` to the name of an existing public bucket.

The secret key is backend-only. Never put it in browser code, a
`NEXT_PUBLIC_*` variable, screenshots, support tickets, or Git.

Because Milaan provisions accounts through its backend, disable unrestricted
public signup in the Supabase Auth provider settings (or, at minimum, require
email confirmation). This prevents an external client from creating an
unverified identity and attempting to claim a legacy email during migration.

## 2. Connect Prisma to Supabase PostgreSQL

In **Connect**, create/copy the Prisma connection string. For this long-running
NestJS server, use the session pooler URI (port `5432`) as `DATABASE_URL`.
Keep special characters in the database password URL-encoded.

```env
DATABASE_URL="postgresql://prisma.PROJECT_REF:URL_ENCODED_PASSWORD@POOLER_HOST:5432/postgres"
```

For serverless deployment, use the transaction pooler on port `6543`, append
`?pgbouncer=true`, and keep a session/direct URL available for migrations.

## 3. Configure the backend

Copy `.env.example` to `.env` and replace all placeholder values. The minimum
Supabase configuration is:

```env
SUPABASE_URL=https://PROJECT_REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
SUPABASE_JWKS_URL=https://PROJECT_REF.supabase.co/auth/v1/.well-known/jwks.json
SUPABASE_STORAGE_BUCKET=restaurant-assets
```

For Docker, keep these Supabase values and `DATABASE_URL` in the ignored
`.env.supabase` file. Compose loads `.env` for Milaan settings and
`.env.supabase` for the hosted database/auth connection.

`COOKIE_SECURE=false` is correct only for local HTTP. Set it to `true` behind
production HTTPS.
For Vercel, add `CRON_SECRET` as a backend environment variable using a random
value of at least 16 characters, with no spaces. The configured Vercel Cron
routes use it to authenticate scheduled report, webhook, order, and VERI*FACTU
work. These one-minute schedules require Vercel Pro or Enterprise; Hobby
projects only support one cron execution per day.

Set these backend variables in the Vercel project environment:
`DATABASE_URL` (Supabase transaction pooler URL on port `6543`, with
`?pgbouncer=true`), `JWT_SECRET` (unique random value), `SUPABASE_URL`,
`SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`,
`SUPABASE_JWKS_URL`, `SUPABASE_STORAGE_BUCKET`, `CRON_SECRET`, and
`COOKIE_SECURE=true`. Use a session/direct database URL locally when applying
migrations; do not run Prisma migrations through the transaction pooler.

## 4. Apply the schema

```bash
pnpm --filter @nodedr-restaurant/backend prisma:generate
pnpm --filter @nodedr-restaurant/backend prisma:deploy
```

The migration adds `users.authUserId`, the unique link to `auth.users.id`.
Existing Milaan users remain valid records and are linked on their first
successful Supabase login when the verified email matches.

## 5. Create the platform operator

Set `PLATFORM_ADMIN_EMAILS` to the approved Milaan operator emails. The first
email can be bootstrapped with `PLATFORM_ADMIN_PASSWORD` and
`PLATFORM_ADMIN_NAME`. Restaurant owners who are not in that allowlist cannot
open `/admin`, even if their restaurant role is `OWNER`.

## Current phase boundary

Menu images and restaurant logos are stored in the configured Supabase
Storage bucket; uploads are validated by file signature before they are sent.
The bucket must be public because the application stores and serves its public
object URLs.
Before moving an existing self-hosted installation to Vercel, run
`pnpm --filter @nodedr-restaurant/backend uploads:migrate` from the existing
deployment with its database and local uploads directory available. This
uploads legacy `/api/uploads/...` files and updates their database URLs.

Email/password signup, login, logout, token refresh, staff credential
management, REST authorization, and authenticated private Realtime channels
use Supabase. Apply the Prisma migrations to create branch/user-topic
authorization, then disable **Allow public access** under Supabase Realtime
settings so subscriptions must use private channels. Run
`pnpm --filter @nodedr-restaurant/backend prisma:deploy` against the Supabase
database before the first deployment so the authorization policy is present.
Shared-terminal PIN login is temporarily disabled because a local PIN must not
mint a Supabase identity token. It needs a separate device-session design
before production rollout.

The backend's USB/network ESC/POS printing still requires a printer reachable
from the backend machine. A Vercel function cannot access a till's USB device
or private LAN printer; browser printing remains available, but a separate
local printer bridge has not yet been implemented.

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
```

For Docker, keep these Supabase values and `DATABASE_URL` in the ignored
`.env.supabase` file. Compose loads `.env` for Milaan settings and
`.env.supabase` for the hosted database/auth connection.

`COOKIE_SECURE=false` is correct only for local HTTP. Set it to `true` behind
production HTTPS.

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

Email/password signup, login, logout, token refresh, staff credential
management, REST authorization and Socket.IO authorization use Supabase.
Shared-terminal PIN login is temporarily disabled because a local PIN must not
mint a Supabase identity token. It needs a separate device-session design
before production rollout.

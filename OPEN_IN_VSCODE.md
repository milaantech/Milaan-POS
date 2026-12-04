# Open Milaan POS in VS Code

## 1. Install requirements

- Node.js 22 or newer
- pnpm 11 (`corepack enable`)
- Visual Studio Code

## 2. Configure private environment values

Copy the example files. Do not commit the real files.

```bash
cp .env.example .env
cp apps/backend/.env.example apps/backend/.env
```

Add the following values to `apps/backend/.env`:

```env
DATABASE_URL=postgresql://YOUR_SUPABASE_SESSION_POOLER_URL
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
SUPABASE_JWKS_URL=https://YOUR_PROJECT_REF.supabase.co/auth/v1/.well-known/jwks.json
```

The secret key and database password must stay in ignored `.env` files only.

## 3. Install and migrate

Run from the project root:

```bash
corepack enable
pnpm install
pnpm --filter @nodedr-restaurant/types build
pnpm --filter @nodedr-restaurant/backend prisma:generate
pnpm --filter @nodedr-restaurant/backend prisma:deploy
```

## 4. Start the project

```bash
pnpm dev
```

Open:

- Restaurant login: http://localhost:3000/login
- Platform admin login: http://localhost:3000/login?as=admin
- Milaan company dashboard: http://localhost:3000/admin

If the web app uses a different port, use the URL shown by Next.js in the
terminal.

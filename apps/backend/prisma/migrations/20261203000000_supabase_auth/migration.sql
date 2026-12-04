-- Link application users to identities managed by Supabase Auth.
-- Nullable keeps existing installations migratable; the first successful
-- Supabase login links a matching legacy email automatically.
ALTER TABLE "users" ADD COLUMN "authUserId" TEXT;
ALTER TABLE "users" ALTER COLUMN "passwordHash" DROP NOT NULL;

CREATE UNIQUE INDEX "users_authUserId_key" ON "users"("authUserId");

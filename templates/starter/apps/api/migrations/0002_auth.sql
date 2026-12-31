-- Exact Better Auth native D1 table layout, selected in ADR 0001.
CREATE TABLE "user" (
  "id" TEXT NOT NULL PRIMARY KEY, "name" TEXT NOT NULL, "email" TEXT NOT NULL UNIQUE,
  "emailVerified" INTEGER NOT NULL, "image" TEXT, "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL,
  credential_revision INTEGER NOT NULL DEFAULT 0 CHECK (typeof(credential_revision)='integer' AND credential_revision BETWEEN 0 AND 9007199254740991)
);
-- statement-breakpoint
CREATE TABLE "account" (
  "id" TEXT NOT NULL PRIMARY KEY, "accountId" TEXT NOT NULL, "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "accessToken" TEXT, "refreshToken" TEXT, "idToken" TEXT, "accessTokenExpiresAt" DATE, "refreshTokenExpiresAt" DATE,
  "scope" TEXT, "password" TEXT, "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL
);
-- statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account"("userId");
-- statement-breakpoint
CREATE UNIQUE INDEX auth_account_provider_account_unique ON "account"("providerId","accountId");
-- statement-breakpoint
CREATE TABLE "session" (
  "id" TEXT NOT NULL PRIMARY KEY, "expiresAt" DATE NOT NULL, "token" TEXT NOT NULL UNIQUE,
  "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL, "ipAddress" TEXT, "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);
-- statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session"("userId");
-- statement-breakpoint
CREATE TABLE "verification" (
  "id" TEXT NOT NULL PRIMARY KEY, "identifier" TEXT NOT NULL, "value" TEXT NOT NULL,
  "expiresAt" DATE NOT NULL, "createdAt" DATE NOT NULL, "updatedAt" DATE NOT NULL
);
-- statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");
-- statement-breakpoint
CREATE TABLE "rateLimit" (
  "id" TEXT NOT NULL PRIMARY KEY, "key" TEXT NOT NULL UNIQUE, "count" INTEGER NOT NULL, "lastRequest" BIGINT NOT NULL
);
-- statement-breakpoint
CREATE TABLE auth_local_mail (
  id TEXT PRIMARY KEY NOT NULL, recipient TEXT NOT NULL, purpose TEXT NOT NULL CHECK (purpose IN ('verify_email','reset_password')),
  url TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL CHECK (expires_at>created_at)
);
-- statement-breakpoint
CREATE INDEX auth_local_mail_expiry_idx ON auth_local_mail(expires_at,created_at);
-- statement-breakpoint
CREATE TRIGGER credential_revoke_on_password_change AFTER UPDATE OF password ON account
WHEN OLD.providerId='credential' AND NEW.password IS NOT OLD.password
BEGIN
  UPDATE "user" SET credential_revision=credential_revision+1 WHERE id=NEW.userId;
  DELETE FROM session WHERE userId=NEW.userId;
  DELETE FROM verification WHERE value=NEW.userId;
END;

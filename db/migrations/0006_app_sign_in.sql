-- "Login with Doxle" for the Doxle creative apps: Better Auth's JWT and OAuth provider tables, as Better Auth 1.5.6
-- with @better-auth/oauth-provider 1.5.6 creates them (generated with its own migration tool, then checked by hand).
-- New tables only. No existing table or row changes.

create table if not exists public."jwks" (
  "id" text not null primary key,
  "publicKey" text not null,
  "privateKey" text not null,
  "createdAt" timestamptz not null,
  "expiresAt" timestamptz
);

create table if not exists public."oauthClient" (
  "id" text not null primary key,
  "clientId" text not null unique,
  "clientSecret" text,
  "disabled" boolean,
  "skipConsent" boolean,
  "enableEndSession" boolean,
  "subjectType" text,
  "scopes" jsonb,
  "userId" text references public."user" ("id") on delete cascade,
  "createdAt" timestamptz,
  "updatedAt" timestamptz,
  "name" text,
  "uri" text,
  "icon" text,
  "contacts" jsonb,
  "tos" text,
  "policy" text,
  "softwareId" text,
  "softwareVersion" text,
  "softwareStatement" text,
  "redirectUris" jsonb not null,
  "postLogoutRedirectUris" jsonb,
  "tokenEndpointAuthMethod" text,
  "grantTypes" jsonb,
  "responseTypes" jsonb,
  "public" boolean,
  "type" text,
  "requirePKCE" boolean,
  "referenceId" text,
  "metadata" jsonb
);

create table if not exists public."oauthRefreshToken" (
  "id" text not null primary key,
  "token" text not null,
  "clientId" text not null references public."oauthClient" ("clientId") on delete cascade,
  "sessionId" text references public."session" ("id") on delete set null,
  "userId" text not null references public."user" ("id") on delete cascade,
  "referenceId" text,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null,
  "revoked" timestamptz,
  "authTime" timestamptz,
  "scopes" jsonb not null
);

create table if not exists public."oauthAccessToken" (
  "id" text not null primary key,
  "token" text not null unique,
  "clientId" text not null references public."oauthClient" ("clientId") on delete cascade,
  "sessionId" text references public."session" ("id") on delete set null,
  "userId" text references public."user" ("id") on delete cascade,
  "referenceId" text,
  "refreshId" text references public."oauthRefreshToken" ("id") on delete cascade,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null,
  "scopes" jsonb not null
);

create table if not exists public."oauthConsent" (
  "id" text not null primary key,
  "clientId" text not null references public."oauthClient" ("clientId") on delete cascade,
  "userId" text references public."user" ("id") on delete cascade,
  "referenceId" text,
  "scopes" jsonb not null,
  "createdAt" timestamptz not null,
  "updatedAt" timestamptz not null
);

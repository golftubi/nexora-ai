# Nexora AI

**One Platform. Multiple Intelligences.**

Nexora AI is a modular AI workspace built with Next.js, TypeScript, Vercel AI SDK, Vercel AI Gateway, Neon PostgreSQL and Better Auth.

## Specialist assistants
- General Intelligence
- Technology & Developer
- Business & Entrepreneurship
- Research & Documents
- Education & Learning
- Security & Intelligence (restricted by a server-side email allowlist)

## Local development
1. Install Node.js 22 or later.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Set the Neon database connection string, Better Auth secret and AI Gateway model.
5. Run `npm run db:auth:migrate`.
6. Run `npm run db:app:migrate`.
7. Run `npm run dev`.

## Environment variables
- `DATABASE_URL`: Neon pooled PostgreSQL connection string; server-only.
- `BETTER_AUTH_SECRET`: random secret, at least 32 characters.
- `BETTER_AUTH_URL`: canonical production origin; leave unset for preview deployments if relying on request-origin inference.
- `NEXT_PUBLIC_APP_URL`: public app origin.
- `AI_GATEWAY_MODEL`: exact provider/model ID supported by Vercel AI Gateway.
- `NEXORA_SECURITY_ADMIN_EMAILS`: comma-separated allowlist for the restricted Security & Intelligence assistant.

Never commit secrets or expose database/auth credentials through `NEXT_PUBLIC_*` variables.

## Database
Better Auth owns the authentication tables (`user`, `session`, `account`, and `verification`). Run the Better Auth migration first, then apply `db/schema.sql` for organisations, memberships, assistant catalogue, conversations, messages, usage records and audit logs.

See [README-NEON-MIGRATION.md](./README-NEON-MIGRATION.md) for the deployment checklist.

## Current implementation scope
The current implementation includes the specialist workspace UI, email/password registration and sign-in, Better Auth session checks on the chat API, server-side restricted-assistant access, and the initial Neon application schema.

The current workspace also includes persistent conversations, Projects, organisation administration, usage metering, the admin console, and a document library for PDF, DOCX and TXT reference material. Document files are extracted in the browser; Nexora stores extracted text and metadata in Neon, not the original binary files. The free plan allows five uploads per month, up to 10 MB per file, and up to 150,000 extracted characters per document. Selected documents can be referenced in chat, with ownership checks and prompt-injection-resistant handling of document contents.

Email delivery for password resets/verification, distributed rate-limit storage, billing, and a full production security review remain follow-on work. The app must not be treated as fully production-ready until outstanding security tests and database bootstrap controls are complete.

## Deploy
Connect this repository to the Vercel project. Configure the environment variables in Vercel Project Settings and redeploy after the Neon database is provisioned. Do not commit secrets.

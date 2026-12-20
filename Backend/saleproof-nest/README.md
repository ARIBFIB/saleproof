# saleproof-nest

SaleProof API on NestJS 12 (Fastify adapter), ported module by module from `../saleproof-api`.
Same routes, same JSON, same MongoDB collections, so the admin screens do not change.

Run: copy `.env.example` to `.env`, then `npm install` and `npm start` (port 4000).
Check: `npm run check` (typecheck + Vitest, no database needed). Swagger UI: http://localhost:4000/docs. Install uses `legacy-peer-deps` (see .npmrc) because @nestjs/swagger does not list TypeScript 7 yet.

## Porting status

| Module                                                                                                  | Status |
| ------------------------------------------------------------------------------------------------------- | ------ |
| Config, MongoDB, health, security headers, CORS, rate limit, error body `{ error }`                     | Done   |
| Auth: login, me, logout, change password, forgot / reset password, guards (`@Auth()`, `@Auth("Owner")`) | Done   |
| Admin Users (list, summary, invite, edit, delete, link), Page Access                                    | Done   |
| Shops, Content / Theme / Features / Ads, Publish Center + history, Data, Media, Downloads               | Todo   |
| Integrations, Backup, Overview, Public API                                                              | Todo   |

## Stack

| Part                                                                                  | Status                                                                                                       |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| ORM: Mongoose (same collections as the old API)                                       | In use                                                                                                       |
| Validation: Zod                                                                       | In use                                                                                                       |
| Security: Helmet + Throttler                                                          | In use                                                                                                       |
| Logging: Pino (nestjs-pino, secrets redacted)                                         | In use                                                                                                       |
| API docs: Swagger at `/docs`                                                          | In use (auth routes have body schemas, other modules get them as they are ported)                            |
| Testing: Vitest + Supertest                                                           | In use                                                                                                       |
| Request context: nestjs-cls (request id, later the current user for audit log)        | In use                                                                                                       |
| Scheduling: @nestjs/schedule                                                          | Installed, first job comes with publish scheduling                                                           |
| Email: Nodemailer / Resend                                                            | Next (forgot-password)                                                                                       |
| Redis (cache, throttler storage), BullMQ (email queue), S3 (files), Socket.IO, Sentry | Not yet: each needs a service or key (REDIS_URL, AWS keys, SENTRY_DSN) and is added when its module needs it |
| Architecture                                                                          | Modular monolith: one Nest module per area (auth, users, shops, ...)                                         |

## How it is built

- Stores (database layer) are plain TypeScript, injected with `@Inject(TOKEN)`; tests replace them with memory stores.
- Request checks use zod schemas through `ZodPipe` (unknown fields are refused with 400).
- No decorator metadata is used, so every dependency is declared with `@Inject(...)`.

## Forgot password and email

`POST /auth/forgot-password` always answers 204, so nobody can find out which emails have accounts. No email provider is connected yet.

- `MAIL_MODE=log` (default in development): the reset link is written to the server log. Use only on your own machine.
- `MAIL_MODE=off` (default when `NODE_ENV=production`): nothing is sent. An Owner makes a link in Admin Users (`POST /admin/users/:id/link`) and passes it on.
- `ADMIN_URL` is the public address of the admin app, used to build the link (`/reset-password?token=...`).
  To send real email, add a class with `sendPasswordReset(to, token)` in `src/mail/mail.ts` and return it from `makeMailer`.

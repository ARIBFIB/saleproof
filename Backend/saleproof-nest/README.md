# saleproof-nest

SaleProof API on NestJS 12 (Fastify adapter), ported module by module from `../saleproof-api`.
Same routes, same JSON, same MongoDB collections, so the admin screens do not change.

Run: copy `.env.example` to `.env`, then `npm install` and `npm start` (port 4000).
Check: `npm run check` (typecheck + Vitest, no database needed). Swagger UI: http://localhost:4000/docs. Install uses `legacy-peer-deps` (see .npmrc) because @nestjs/swagger does not list TypeScript 7 yet.

## Porting status
| Module | Status |
|---|---|
| Config, MongoDB, health, security headers, CORS, rate limit, error body `{ error }` | Done |
| Auth: login, me, logout, change password, reset password, guards (`@Auth()`, `@Auth("Owner")`) | Done |
| Admin Users, Page Access | Todo |
| Shops, Content / Theme / Features / Ads, Publish Center + history, Data, Media, Downloads | Todo |
| Integrations, Backup, Overview, Public API | Todo |

## Stack
| Part | Status |
|---|---|
| ORM: Mongoose (same collections as the old API) | In use |
| Validation: Zod | In use |
| Security: Helmet + Throttler | In use |
| Logging: Pino (nestjs-pino, secrets redacted) | In use |
| API docs: Swagger at `/docs` | In use (auth routes have body schemas, other modules get them as they are ported) |
| Testing: Vitest + Supertest | In use |
| Scheduling: @nestjs/schedule | Installed, first job comes with publish scheduling |
| Email: Nodemailer / Resend | Next (forgot-password) |
| Redis (cache, throttler storage), BullMQ (email queue), S3 (files), Socket.IO, Sentry | Not yet: each needs a service or key (REDIS_URL, AWS keys, SENTRY_DSN) and is added when its module needs it |
| Architecture | Modular monolith: one Nest module per area (auth, users, shops, ...) |

## How it is built
- Stores (database layer) are plain TypeScript, injected with `@Inject(TOKEN)`; tests replace them with memory stores.
- Request checks use zod schemas through `ZodPipe` (unknown fields are refused with 400).
- No decorator metadata is used, so every dependency is declared with `@Inject(...)`.

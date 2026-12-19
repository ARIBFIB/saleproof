# saleproof-nest

SaleProof API on NestJS 12 (Fastify adapter), ported module by module from `../saleproof-api`.
Same routes, same JSON, same MongoDB collections, so the admin screens do not change.

Run: copy `.env.example` to `.env`, then `npm install` and `npm start` (port 4000).
Check: `npm run check` (typecheck + tests, no database needed).

## Porting status
| Module | Status |
|---|---|
| Config, MongoDB, health, security headers, CORS, rate limit, error body `{ error }` | Done |
| Auth: login, me, logout, change password, reset password, guards (`@Auth()`, `@Auth("Owner")`) | Done |
| Admin Users, Page Access | Todo |
| Shops, Content / Theme / Features / Ads, Publish Center + history, Data, Media, Downloads | Todo |
| Integrations, Backup, Overview, Public API | Todo |

## How it is built
- Stores (database layer) are plain TypeScript, injected with `@Inject(TOKEN)`; tests replace them with memory stores.
- Request checks use zod schemas through `ZodPipe` (unknown fields are refused with 400).
- No decorator metadata is used, so every dependency is declared with `@Inject(...)`.

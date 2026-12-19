import helmet from "@fastify/helmet";
import cors from "@fastify/cors";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";

// Shared by main.ts and the tests: security headers and CORS.
export async function setupApp(app: NestFastifyApplication, corsOrigins: string[]): Promise<void> {
  await app.register(helmet as never);
  await app.register(cors as never, { origin: corsOrigins, methods: ["GET", "POST", "PUT", "PATCH", "DELETE"] });
}

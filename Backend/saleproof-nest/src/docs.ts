import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

// Swagger UI at /docs (JSON at /docs-json). Sign in with POST /auth/login, then press Authorize and paste the token.
export function setupDocs(app: NestFastifyApplication): void {
  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle("SaleProof API").setVersion("0.1.0").addBearerAuth().build(),
  );
  SwaggerModule.setup("docs", app, doc);
}

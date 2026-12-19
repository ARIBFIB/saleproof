import { Catch, HttpException, Logger, type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";
import type { FastifyReply } from "fastify";

// One place for all errors, same body as the old API: { error: "message" }.
// Details of server errors go to the log, not to the visitor.
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger("Errors");

  catch(err: unknown, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    if (err instanceof HttpException) {
      const status = err.getStatus();
      const body = err.getResponse();
      const raw = typeof body === "string" ? body : (body as { message?: string | string[] }).message;
      const message = Array.isArray(raw) ? raw[0] : (raw ?? err.message);
      if (status >= 500) this.log.error(err.message, err.stack);
      reply.status(status).send({ error: status >= 500 ? "Something went wrong." : status === 404 ? "Not found." : message });
      return;
    }
    this.log.error(err instanceof Error ? err.message : String(err), err instanceof Error ? err.stack : undefined);
    reply.status(500).send({ error: "Something went wrong." });
  }
}

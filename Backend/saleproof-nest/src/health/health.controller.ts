import { Controller, Get, Inject, Res } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import type { FastifyReply } from "fastify";
import { PING } from "../db/tokens";

@Controller("health")
export class HealthController {
  constructor(@Inject(PING) private readonly ping: () => Promise<boolean>) {}

  @Get()
  @SkipThrottle()
  async check(@Res({ passthrough: true }) reply: FastifyReply) {
    const db = await this.ping();
    reply.status(db ? 200 : 503);
    return { ok: db, db: db ? "connected" : "down" };
  }
}

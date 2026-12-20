import { Body, Controller, Get, HttpCode, Inject, Post, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import { ZodPipe } from "../common/zod.pipe";
import { Auth } from "./auth.guard";
import { AuthService, publicUser } from "./auth.service";
import { bearer } from "./session";
import type { UserRecord } from "./store";

const newPassword = z.string().min(10).max(200);
const LoginBody = z.object({ email: z.string().max(200), password: z.string().min(1).max(200), keep: z.boolean().optional() }).strict();
const ChangeBody = z.object({ current: z.string().min(1).max(200), password: newPassword }).strict();
const ForgotBody = z.object({ email: z.string().max(200) }).strict();
const ResetBody = z.object({ token: z.string().min(20).max(200), password: newPassword }).strict();

const schema = (z_: z.ZodType) => ({ schema: z.toJSONSchema(z_) as Record<string, unknown> });

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post("login")
  @ApiBody(schema(LoginBody))
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@Body(new ZodPipe(LoginBody)) body: z.infer<typeof LoginBody>) {
    return this.auth.login(body.email, body.password, body.keep ?? false);
  }

  @Get("me")
  @ApiBearerAuth()
  @Auth()
  me(@Req() req: FastifyRequest) {
    return { user: publicUser(req.user as UserRecord) };
  }

  @Post("logout")
  @HttpCode(204)
  async logout(@Req() req: FastifyRequest): Promise<void> {
    await this.auth.logout(bearer(req));
  }

  @Post("change-password")
  @ApiBearerAuth()
  @ApiBody(schema(ChangeBody))
  @HttpCode(204)
  @Auth()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async changePassword(@Req() req: FastifyRequest, @Body(new ZodPipe(ChangeBody)) body: z.infer<typeof ChangeBody>): Promise<void> {
    await this.auth.changePassword(req.user as UserRecord, bearer(req), body.current, body.password);
  }

  // Always 204. The email is only used if it belongs to an active user (see AuthService.forgotPassword).
  @Post("forgot-password")
  @ApiBody(schema(ForgotBody))
  @HttpCode(204)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  forgotPassword(@Body(new ZodPipe(ForgotBody)) body: z.infer<typeof ForgotBody>): void {
    this.auth.forgotPassword(body.email);
  }

  @Post("reset-password")
  @ApiBody(schema(ResetBody))
  @HttpCode(204)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async resetPassword(@Body(new ZodPipe(ResetBody)) body: z.infer<typeof ResetBody>): Promise<void> {
    await this.auth.resetPassword(body.token, body.password);
  }
}

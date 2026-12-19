import { applyDecorators, Inject, Injectable, SetMetadata, UseGuards, type CanActivate, type ExecutionContext, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { FastifyRequest } from "fastify";
import { bearer, sha } from "./session";
import type { AuthStore, Role, UserRecord } from "./store";
import { AUTH_STORE } from "./tokens";

declare module "fastify" {
  interface FastifyRequest {
    user?: UserRecord;
  }
}

const ROLES = "roles";

// @Auth()                  any signed-in user
// @Auth("Owner","Editor")  only those roles (403 for the rest)
// Guards run before body validation, so a visitor who is not signed in always gets 401.
export const Auth = (...roles: Role[]) => applyDecorators(SetMetadata(ROLES, roles), UseGuards(AuthGuard));

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(AUTH_STORE) private readonly store: AuthStore,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<FastifyRequest>();
    const token = bearer(req);
    const session = token ? await this.store.findSession(sha(token)) : null;
    const user = session && session.expiresAt.getTime() > Date.now() ? await this.store.findUserById(session.userId) : null;
    if (!user || !user.active) throw new UnauthorizedException("Please sign in.");
    req.user = user;
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES, [ctx.getHandler(), ctx.getClass()]) ?? [];
    if (roles.length && !roles.includes(user.role)) throw new ForbiddenException("Your account does not have permission to do this.");
    return true;
  }
}

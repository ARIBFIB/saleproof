import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { mongoStore } from "./mongoStore";
import { AUTH_STORE } from "./tokens";

// The store is a provider, so other modules (and tests) can use or replace it.
@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, { provide: AUTH_STORE, useValue: mongoStore }],
  exports: [AUTH_STORE, AuthGuard],
})
export class AuthModule {}

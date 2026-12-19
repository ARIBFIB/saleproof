import { type DynamicModule, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AuthModule } from "./auth/auth.module";
import { ErrorFilter } from "./common/error.filter";
import { pingDb } from "./db/db";
import { PING } from "./db/tokens";
import { HealthController } from "./health/health.controller";

@Module({})
export class AppModule {
  // `ping` can be replaced in tests (no real database needed).
  static register(opts: { ping?: () => Promise<boolean> } = {}): DynamicModule {
    return {
      module: AppModule,
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 200 }]), AuthModule],
      controllers: [HealthController],
      providers: [
        { provide: PING, useValue: opts.ping ?? pingDb },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
    };
  }
}

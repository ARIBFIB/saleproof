import { type DynamicModule, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ScheduleModule } from "@nestjs/schedule";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import { AdminModule } from "./admin/admin.module";
import { AuthModule } from "./auth/auth.module";
import { ErrorFilter } from "./common/error.filter";
import { pingDb } from "./db/db";
import { PING } from "./db/tokens";
import { HealthController } from "./health/health.controller";

@Module({})
export class AppModule {
  // `ping` can be replaced in tests (no real database needed).
  static register(opts: { ping?: () => Promise<boolean>; logLevel?: string } = {}): DynamicModule {
    return {
      module: AppModule,
      imports: [
        // Pino: JSON logs, secrets never printed. Set LOG_LEVEL=silent to turn logs off (tests).
        LoggerModule.forRoot({
          pinoHttp: {
            level: opts.logLevel ?? "info",
            redact: ["req.headers.authorization", "req.headers.cookie"],
            autoLogging: { ignore: (req) => req.url === "/health" },
          },
        }),
        ScheduleModule.forRoot(),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 200 }]),
        AuthModule,
        AdminModule,
      ],
      controllers: [HealthController],
      providers: [
        { provide: PING, useValue: opts.ping ?? pingDb },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
    };
  }
}

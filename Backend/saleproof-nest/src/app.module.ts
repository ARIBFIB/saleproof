import { type DynamicModule, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ScheduleModule } from "@nestjs/schedule";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { ClsModule } from "nestjs-cls";
import { LoggerModule } from "nestjs-pino";
import { AdminModule } from "./admin/admin.module";
import { AuthModule } from "./auth/auth.module";
import { ErrorFilter } from "./common/error.filter";
import { pingDb } from "./db/db";
import { PING } from "./db/tokens";
import { HealthController } from "./health/health.controller";
import { makeMailer, type MailMode, type Mailer } from "./mail/mail";
import { MailModule } from "./mail/mail.module";

@Module({})
export class AppModule {
  // `ping` can be replaced in tests (no real database needed).
  static register(opts: { ping?: () => Promise<boolean>; logLevel?: string; mailer?: Mailer; mailMode?: MailMode; adminUrl?: string } = {}): DynamicModule {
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
        // Request context (request id now, current user for an audit log later) kept across async calls.
        ClsModule.forRoot({ global: true, middleware: { mount: true, generateId: true } }),
        ScheduleModule.forRoot(),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 200 }]),
        MailModule.register(opts.mailer ?? makeMailer(opts.mailMode ?? "off", opts.adminUrl ?? "http://localhost:3001")),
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

import { type DynamicModule, Global, Module } from "@nestjs/common";
import { MAILER, type Mailer } from "./mail";

// Global, so AuthService gets the mailer without every module importing this one.
@Global()
@Module({})
export class MailModule {
  static register(mailer: Mailer): DynamicModule {
    return { module: MailModule, providers: [{ provide: MAILER, useValue: mailer }], exports: [MAILER] };
  }
}

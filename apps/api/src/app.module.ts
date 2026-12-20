import { ThrottlerModule } from "@nestjs/throttler";
import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { AccountsModule } from "@/accounts/accounts.module";
import { AuthModule } from "@/auth/auth.module";
import { CardsModule } from "@/cards/cards.module";
import { CategoriesModule } from "@/categories/categories.module";
import { DatabaseModule } from "@/common/database/database.module";
import { ClientThrottlerGuard } from "@/common/guards/client-throttler.guard";
import { SessionGuard } from "@/common/guards/session.guard";
import { localeMiddleware } from "@/common/i18n/locale";
import { TransformResponseInterceptor } from "@/common/interceptors/transform-response.interceptor";
import { CronModule } from "@/cron/cron.module";
import { ExportModule } from "@/export/export.module";
import { HealthModule } from "@/health/health.module";
import { HoldingsModule } from "@/holdings/holdings.module";
import { InstitutionsModule } from "@/institutions/institutions.module";
import { InsuranceModule } from "@/insurance/insurance.module";
import { LoansModule } from "@/loans/loans.module";
import { RatesModule } from "@/rates/rates.module";
import { RecurringModule } from "@/recurring/recurring.module";
import { RetirementModule } from "@/retirement/retirement.module";
import { SettingsModule } from "@/settings/settings.module";
import { TaxModule } from "@/tax/tax.module";
import { TransactionsModule } from "@/transactions/transactions.module";

@Module({
  imports: [
    // per-IP ceiling for every route; the auth routes set tighter limits
    ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 600 }]),
    // Local dev runs from apps/api: also read the repo-root .env (Docker passes real env vars).
    ConfigModule.forRoot({ isGlobal: true, envFilePath: [".env", "../../.env"] }),
    DatabaseModule,
    AuthModule,
    HealthModule,
    InstitutionsModule,
    CategoriesModule,
    AccountsModule,
    CardsModule,
    LoansModule,
    InsuranceModule,
    TransactionsModule,
    RecurringModule,
    TaxModule,
    HoldingsModule,
    RatesModule,
    RetirementModule,
    SettingsModule,
    ExportModule,
    CronModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ClientThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_INTERCEPTOR, useClass: TransformResponseInterceptor },
  ],
})
export class AppModule implements NestModule {
  // Accept-Language (th|en) -> request-scoped locale for tr(). A middleware (not an interceptor) so the
  // guards see it too; module middleware runs after the body parsers, which would drop the async context.
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(localeMiddleware).forRoutes({ path: "*splat", method: RequestMethod.ALL });
  }
}

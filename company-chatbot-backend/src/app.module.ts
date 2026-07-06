import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { validateEnv, type Env } from './config/env.validation';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { DatabaseModule } from './database/database.module';
import { OpenAiModule } from './openai/openai.module';
import { RateLimitModule } from './ratelimit/rate-limit.module';
import { RealtimeModule } from './realtime/realtime.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { ThreadsModule } from './threads/threads.module';
import { CompanyModule } from './company/company.module';
import { DocumentsModule } from './documents/documents.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { ChatModule } from './chat/chat.module';
import { PublicWidgetModule } from './public-widget/public-widget.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    // Serves the built widget bundle at /widget-assets (referenced by /embed/:key).
    ServeStaticModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => [
        {
          rootPath: resolve(
            process.cwd(),
            config.get('WIDGET_ASSETS_DIR', { infer: true }),
          ),
          serveRoot: '/widget-assets',
        },
      ],
    }),
    DatabaseModule,
    OpenAiModule,
    RateLimitModule,
    RealtimeModule,
    HealthModule,
    AuthModule,
    ThreadsModule,
    CompanyModule,
    DocumentsModule,
    AnalyticsModule,
    ChatModule,
    PublicWidgetModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
  ],
})
export class AppModule {}

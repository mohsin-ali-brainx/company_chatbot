import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { Env } from '../config/env.validation';
import { ChatGateway } from './chat.gateway';
import { RealtimeService } from './realtime.service';

// Global: feature modules inject RealtimeService to emit events. Registers its
// own JwtModule so the gateway can verify handshake tokens independently.
@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
      }),
    }),
  ],
  providers: [ChatGateway, RealtimeService],
  exports: [RealtimeService],
})
export class RealtimeModule {}
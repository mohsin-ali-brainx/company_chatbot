import { Global, Module } from '@nestjs/common';
import { RateLimitService } from './rate-limit.service';

// Global so Chat + PublicWidget can inject it without re-importing.
@Global()
@Module({
  providers: [RateLimitService],
  exports: [RateLimitService],
})
export class RateLimitModule {}
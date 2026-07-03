import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { EmbedService } from './embed.service';

// Shared by CompanyModule (backfill embed key) and PublicWidgetModule (Phase 8).
@Module({
  imports: [DatabaseModule],
  providers: [EmbedService],
  exports: [EmbedService],
})
export class EmbedModule {}
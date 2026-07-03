import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { EmbedModule } from '../widget/embed.module';
import { CompanyController } from './company.controller';
import { CompanyService } from './company.service';

@Module({
  imports: [DatabaseModule, EmbedModule],
  controllers: [CompanyController],
  providers: [CompanyService],
})
export class CompanyModule {}
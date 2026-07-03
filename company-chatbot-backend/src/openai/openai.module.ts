import { Global, Module } from '@nestjs/common';
import { OpenAiService } from './openai.service';
import { VectorStoreService } from './vector-store.service';

// Global: these are needed by Auth, Chat, Documents, Company, PublicWidget.
@Global()
@Module({
  providers: [OpenAiService, VectorStoreService],
  exports: [OpenAiService, VectorStoreService],
})
export class OpenAiModule {}
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import type { Env } from '../config/env.validation';
import { COMPANY_MODEL, companySchema } from './schemas/company.schema';
import { USER_MODEL, userSchema } from './schemas/user.schema';
import { THREAD_MODEL, threadSchema } from './schemas/thread.schema';
import { MESSAGE_MODEL, messageSchema } from './schemas/message.schema';
import { KNOWLEDGE_DOCUMENT_MODEL, documentSchema } from './schemas/document.schema';

// forFeature registration lives here and MongooseModule is re-exported, so any
// feature module that imports DatabaseModule can @InjectModel(...) directly.
const features = MongooseModule.forFeature([
  { name: COMPANY_MODEL, schema: companySchema },
  { name: USER_MODEL, schema: userSchema },
  { name: THREAD_MODEL, schema: threadSchema },
  { name: MESSAGE_MODEL, schema: messageSchema },
  { name: KNOWLEDGE_DOCUMENT_MODEL, schema: documentSchema },
]);

// Replaces src/lib/db.ts — Nest owns the single connection + reconnection.
// bufferCommands:false + a short server-selection timeout mirror the old options
// so a down database surfaces quickly instead of hanging requests.
@Module({
  imports: [
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        uri: config.get('MONGODB_URI', { infer: true }),
        bufferCommands: false,
        serverSelectionTimeoutMS: 5000,
      }),
    }),
    features,
  ],
  exports: [features],
})
export class DatabaseModule {}
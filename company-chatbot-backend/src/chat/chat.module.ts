import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ChatStreamService } from './chat-stream.service';

@Module({
  imports: [DatabaseModule],
  controllers: [ChatController],
  providers: [ChatService, ChatStreamService],
  exports: [ChatService, ChatStreamService],
})
export class ChatModule {}
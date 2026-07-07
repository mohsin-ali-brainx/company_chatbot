import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { EmbedModule } from '../widget/embed.module';
import { ChatModule } from '../chat/chat.module';
import { PublicChatController } from './public-chat.controller';
import { PublicChatService } from './public-chat.service';
import { WidgetConfigController } from './widget-config.controller';
import { WidgetLoaderController } from './widget-loader.controller';
import { EmbedController } from './embed.controller';
import { PublicRealtimeCallController } from './public-realtime-call.controller';
import { PublicRealtimeCallService } from './public-realtime-call.service';

@Module({
  imports: [DatabaseModule, EmbedModule, ChatModule],
  controllers: [
    PublicChatController,
    WidgetConfigController,
    WidgetLoaderController,
    EmbedController,
    PublicRealtimeCallController,
  ],
  providers: [PublicChatService, PublicRealtimeCallService],
})
export class PublicWidgetModule {}
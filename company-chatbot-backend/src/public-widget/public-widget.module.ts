import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { EmbedModule } from '../widget/embed.module';
import { ChatModule } from '../chat/chat.module';
import { PublicChatController } from './public-chat.controller';
import { PublicChatService } from './public-chat.service';
import { WidgetConfigController } from './widget-config.controller';
import { WidgetLoaderController } from './widget-loader.controller';
import { EmbedController } from './embed.controller';

@Module({
  imports: [DatabaseModule, EmbedModule, ChatModule],
  controllers: [
    PublicChatController,
    WidgetConfigController,
    WidgetLoaderController,
    EmbedController,
  ],
  providers: [PublicChatService],
})
export class PublicWidgetModule {}
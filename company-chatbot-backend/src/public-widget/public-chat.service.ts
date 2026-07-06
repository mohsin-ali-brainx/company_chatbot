import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import type { Env } from '../config/env.validation';
import {
  MESSAGE_MODEL,
  type MessageDocument,
} from '../database/schemas/message.schema';
import {
  THREAD_MODEL,
  type ThreadDocument,
} from '../database/schemas/thread.schema';
import type { CompanyDocument } from '../database/schemas/company.schema';
import { companyResourceFilter } from '../common/scope/company-scope.util';
import { VectorStoreService } from '../openai/vector-store.service';
import { ChatStreamService } from '../chat/chat-stream.service';
import { buildThreadTitle } from '../threads/thread.serializer';
import { EmbedService } from '../widget/embed.service';
import type { ChatStreamEvent } from '../common/types/dto';
import type {
  PublicChatHistoryInput,
  PublicChatRequestInput,
} from '../validation/chat.schema';

const GENERIC_CHAT_ERROR_MESSAGE = 'Chat failed. Please try again.';

interface PreparedPublicTurn {
  company: HydratedDocument<CompanyDocument>;
  thread: HydratedDocument<ThreadDocument>;
  history: { role: 'user' | 'assistant'; content: string }[];
  vectorStoreId: string;
  threadId: string;
}

@Injectable()
export class PublicChatService {
  private readonly logger = new Logger(PublicChatService.name);

  constructor(
    @InjectModel(THREAD_MODEL)
    private readonly threadModel: Model<ThreadDocument>,
    @InjectModel(MESSAGE_MODEL)
    private readonly messageModel: Model<MessageDocument>,
    private readonly embed: EmbedService,
    private readonly vectorStore: VectorStoreService,
    private readonly stream: ChatStreamService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  // Returning-visitor history, scoped by embedKey + threadId + visitorId so a
  // visitor can only read their own conversation.
  async getHistory(input: PublicChatHistoryInput) {
    const company = await this.embed.resolveCompanyByEmbedKey(input.embedKey);
    if (!company) {
      throw new NotFoundException('Widget not found');
    }
    const filter = companyResourceFilter(
      company._id.toString(),
      input.threadId,
    );
    if (!filter) {
      throw new BadRequestException('Invalid thread id');
    }
    const thread = await this.threadModel.findOne({
      ...filter,
      source: 'widget',
      visitorId: input.visitorId,
    });
    if (!thread) {
      // Unknown / mismatched thread — return empty rather than leaking existence.
      return { messages: [] };
    }
    const messages = await this.messageModel
      .find({ companyId: company._id, threadId: thread._id })
      .sort({ createdAt: 1 })
      .limit(100);
    return {
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
    };
  }

  async prepare(input: PublicChatRequestInput): Promise<PreparedPublicTurn> {
    const company = await this.embed.resolveCompanyByEmbedKey(input.embedKey);
    if (!company) {
      throw new NotFoundException('Widget not found');
    }
    if (company.widgetConfig?.enabled === false) {
      throw new ForbiddenException('This chat widget is currently disabled');
    }

    const companyId = company._id.toString();
    // Resolve an existing widget thread for this visitor, or start a new one.
    // A stale/foreign threadId silently starts fresh rather than erroring.
    let thread: HydratedDocument<ThreadDocument> | null = null;
    if (input.threadId) {
      const filter = companyResourceFilter(companyId, input.threadId);
      if (filter) {
        thread = await this.threadModel.findOne({
          ...filter,
          source: 'widget',
        });
      }
    }
    if (!thread) {
      thread = await this.threadModel.create({
        companyId: company._id,
        title: buildThreadTitle(input.message),
        source: 'widget',
        visitorId: input.visitorId,
      });
    }

    await this.messageModel.create({
      companyId: company._id,
      threadId: thread._id,
      role: 'user',
      content: input.message,
      source: 'widget',
    });
    thread.updatedAt = new Date();
    await thread.save();

    // Fetch the most recent 50 turns, then reverse to chronological order —
    // sorting ascending + limit would return the OLDEST 50 and lose recent context.
    const history = await this.messageModel
      .find({ companyId: company._id, threadId: thread._id })
      .sort({ createdAt: -1 })
      .limit(50);
    history.reverse();

    const vectorStoreId = await this.vectorStore.ensureRealVectorStore(company);

    return {
      company,
      thread,
      history: history.map((m) => ({ role: m.role, content: m.content })),
      vectorStoreId,
      threadId: thread._id.toString(),
    };
  }

  async *generate(
    prepared: PreparedPublicTurn,
    signal: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent> {
    const { company, thread, history, vectorStoreId } = prepared;
    let assistantText = '';
    let promptTokens = 0;
    let completionTokens = 0;

    try {
      for await (const chunk of this.stream.run(
        {
          systemPrompt:
            company.botConfig?.systemPrompt ?? 'You are a helpful assistant.',
          model: company.botConfig?.model ?? 'gpt-4.1-mini',
          temperature: company.botConfig?.temperature ?? 0.2,
          vectorStoreId,
          messages: history,
        },
        signal,
      )) {
        if (chunk.type === 'token') {
          assistantText += chunk.content;
          yield { type: 'token', content: chunk.content };
        }
        if (chunk.type === 'usage') {
          promptTokens = chunk.usage.promptTokens;
          completionTokens = chunk.usage.completionTokens;
        }
      }
    } catch (error) {
      if (signal.aborted) return;
      const detail = error instanceof Error ? error.message : 'Chat failed';
      this.logger.error(`Public chat stream error: ${detail}`);
      const message =
        this.config.get('NODE_ENV', { infer: true }) === 'production'
          ? GENERIC_CHAT_ERROR_MESSAGE
          : detail;
      yield { type: 'error', message };
      return;
    }

    if (signal.aborted) return;

    const assistantMessage = await this.messageModel.create({
      companyId: company._id,
      threadId: thread._id,
      role: 'assistant',
      content: assistantText,
      promptTokens,
      completionTokens,
      source: 'widget',
    });

    yield {
      type: 'done',
      messageId: assistantMessage._id.toString(),
      usage: { promptTokens, completionTokens },
    };
  }
}

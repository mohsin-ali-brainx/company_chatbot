import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import { COMPANY_MODEL, type CompanyDocument } from '../database/schemas/company.schema';
import { MESSAGE_MODEL, type MessageDocument } from '../database/schemas/message.schema';
import { THREAD_MODEL, type ThreadDocument } from '../database/schemas/thread.schema';
import { companyResourceFilter } from '../common/scope/company-scope.util';
import { VectorStoreService } from '../openai/vector-store.service';
import { RealtimeService } from '../realtime/realtime.service';
import { buildThreadTitle } from '../threads/thread.serializer';
import { ChatStreamService } from './chat-stream.service';
import type { ChatStreamEvent } from '../common/types/dto';

interface PreparedTurn {
  company: HydratedDocument<CompanyDocument>;
  thread: HydratedDocument<ThreadDocument>;
  history: { role: 'user' | 'assistant'; content: string }[];
  vectorStoreId: string;
}

@Injectable()
export class ChatService {
  constructor(
    @InjectModel(COMPANY_MODEL) private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(THREAD_MODEL) private readonly threadModel: Model<ThreadDocument>,
    @InjectModel(MESSAGE_MODEL) private readonly messageModel: Model<MessageDocument>,
    private readonly vectorStore: VectorStoreService,
    private readonly stream: ChatStreamService,
    private readonly realtime: RealtimeService,
  ) {}

  // Everything that must happen BEFORE headers flush: validate, persist the user
  // message, update the thread, load history, ensure a real vector store.
  async prepareUserTurn(companyId: string, input: { threadId: string; message: string }): Promise<PreparedTurn> {
    const filter = companyResourceFilter(companyId, input.threadId);
    if (!filter) {
      throw new BadRequestException('Invalid thread id');
    }

    const [company, thread] = await Promise.all([
      this.companyModel.findById(companyId),
      this.threadModel.findOne(filter),
    ]);
    if (!company) {
      throw new NotFoundException('Company not found');
    }
    if (!thread) {
      throw new NotFoundException('Thread not found');
    }

    const userMessage = await this.messageModel.create({
      companyId,
      threadId: thread._id,
      role: 'user',
      content: input.message,
    });
    this.realtime.emitMessageCreated(companyId, thread._id.toString(), userMessage._id.toString());

    if (thread.title === 'New chat') {
      thread.title = buildThreadTitle(input.message);
      await thread.save();
      this.realtime.emitThreadUpdated(companyId, thread._id.toString());
    } else {
      thread.updatedAt = new Date();
      await thread.save();
    }

    const history = await this.messageModel
      .find({ companyId, threadId: thread._id })
      .sort({ createdAt: 1 })
      .limit(50);

    const vectorStoreId = await this.vectorStore.ensureRealVectorStore(company);

    return {
      company,
      thread,
      history: history.map((m) => ({ role: m.role, content: m.content })),
      vectorStoreId,
    };
  }

  // Streams tokens, then persists the assistant message + emits socket events.
  // Yields SSE events for the controller to write. Errors surface as an error event.
  async *generate(
    companyId: string,
    prepared: PreparedTurn,
    signal: AbortSignal,
    source: 'dashboard' | 'widget' = 'dashboard',
  ): AsyncGenerator<ChatStreamEvent> {
    const { company, thread, history, vectorStoreId } = prepared;
    let assistantText = '';
    let promptTokens = 0;
    let completionTokens = 0;

    try {
      for await (const chunk of this.stream.run(
        {
          systemPrompt: company.botConfig?.systemPrompt ?? 'You are a helpful assistant.',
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
      // Client disconnect aborts the stream; skip persistence and surface an error.
      if (signal.aborted) return;
      yield { type: 'error', message: error instanceof Error ? error.message : 'Chat failed' };
      return;
    }

    if (signal.aborted) return;

    const assistantMessage = await this.messageModel.create({
      companyId,
      threadId: thread._id,
      role: 'assistant',
      content: assistantText,
      promptTokens,
      completionTokens,
      source,
    });

    yield {
      type: 'done',
      messageId: assistantMessage._id.toString(),
      usage: { promptTokens, completionTokens },
    };

    this.realtime.emitMessageCreated(companyId, thread._id.toString(), assistantMessage._id.toString());
    this.realtime.emitThreadUpdated(companyId, thread._id.toString());
  }
}
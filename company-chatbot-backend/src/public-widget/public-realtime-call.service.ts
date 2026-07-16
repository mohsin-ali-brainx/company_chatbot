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
import { MESSAGE_MODEL, type MessageDocument } from '../database/schemas/message.schema';
import { THREAD_MODEL, type ThreadDocument } from '../database/schemas/thread.schema';
import { companyResourceFilter } from '../common/scope/company-scope.util';
import { isDuplicateKeyError } from '../database/db-error.util';
import { EmbedService } from '../widget/embed.service';
import { OpenAiService } from '../openai/openai.service';
import { VectorStoreService } from '../openai/vector-store.service';
import { RealtimeService } from '../realtime/realtime.service';
import {
  REALTIME_CALL_MODEL,
  REALTIME_CALL_VOICE,
} from '../shared/constants';
import type {
  RealtimeSearchRequestInput,
  RealtimeSessionRequestInput,
  RealtimeTranscriptRequestInput,
} from '../validation/realtime.schema';

// The model is instructed to call this before answering anything company-
// specific, and the arguments it sends back are handed to VectorStoreService
// the same way ChatStreamService's file_search tool grounds text chat — just
// via an explicit function-call round trip instead of a Responses API tool,
// since the Realtime session has no built-in file_search hookup.
const SEARCH_DOCUMENTS_TOOL = {
  type: 'function' as const,
  name: 'search_documents',
  description:
    "Search this company's knowledge base for information relevant to the visitor's question. Call this before answering any question about the company, its products, services, policies, or documentation, and base your answer on the results. If the results don't contain the answer, say you don't know rather than guessing.",
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: "A concise search query capturing what the visitor wants to know.",
      },
    },
    required: ['query'],
  },
};

const SEARCH_TOOL_INSTRUCTIONS =
  "\n\nYou have access to a search_documents tool backed by this company's knowledge base. Call it before answering any question about the company, its products, services, policies, or documentation, and base your answer on the results.";

// Ephemeral client_secret only needs to live long enough for the browser to
// finish the SDP handshake right after receiving it — it does not bound call
// duration (see REALTIME_CALL_MAX_DURATION_SECONDS, enforced client-side).
const CLIENT_SECRET_TTL_SECONDS = 60;

export interface MockSessionResponse {
  mock: true;
  clientSecret: '';
  expiresAt: 0;
  threadId: string;
  model: string;
  voice: string;
  maxDurationSeconds: number;
}

export interface RealSessionResponse {
  mock: false;
  clientSecret: string;
  expiresAt: number;
  threadId: string;
  model: string;
  voice: string;
  maxDurationSeconds: number;
}

@Injectable()
export class PublicRealtimeCallService {
  private readonly logger = new Logger(PublicRealtimeCallService.name);

  constructor(
    @InjectModel(THREAD_MODEL)
    private readonly threadModel: Model<ThreadDocument>,
    @InjectModel(MESSAGE_MODEL)
    private readonly messageModel: Model<MessageDocument>,
    private readonly embed: EmbedService,
    private readonly vectorStore: VectorStoreService,
    private readonly openai: OpenAiService,
    private readonly realtime: RealtimeService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private async resolveCallThread(
    companyId: string,
    threadId: string,
    visitorId: string,
  ): Promise<HydratedDocument<ThreadDocument> | null> {
    const filter = companyResourceFilter(companyId, threadId);
    if (!filter) return null;
    return this.threadModel.findOne({ ...filter, source: 'call', visitorId });
  }

  async createSession(
    input: RealtimeSessionRequestInput,
  ): Promise<MockSessionResponse | RealSessionResponse> {
    const company = await this.embed.resolveCompanyByEmbedKey(input.embedKey);
    if (!company) {
      throw new NotFoundException('Widget not found');
    }
    // voiceEnabled defaults to false, so the guard is "not explicitly true" —
    // unlike widgetConfig.enabled, whose guard is "not explicitly false".
    if (company.widgetConfig?.voiceEnabled !== true) {
      throw new ForbiddenException('Voice calls are not enabled for this widget');
    }

    const companyId = company._id.toString();
    let thread: HydratedDocument<ThreadDocument> | null = null;
    if (input.threadId) {
      thread = await this.resolveCallThread(companyId, input.threadId, input.visitorId);
    }
    if (!thread) {
      thread = await this.threadModel.create({
        companyId: company._id,
        title: 'Voice call',
        source: 'call',
        visitorId: input.visitorId,
      });
    }

    const maxDurationSeconds = this.config.get('REALTIME_CALL_MAX_DURATION_SECONDS', {
      infer: true,
    });

    if (this.openai.isDevKey()) {
      // A WebRTC handshake can't be meaningfully faked the way the text-chat
      // mock stream is — the frontend must treat mock:true as an immediate
      // "unavailable in this environment" state, not attempt a connection.
      this.logger.warn(`Returning MOCK call session — isDevKey()=true (company=${company.name})`);
      return {
        mock: true,
        clientSecret: '',
        expiresAt: 0,
        threadId: thread._id.toString(),
        model: REALTIME_CALL_MODEL,
        voice: REALTIME_CALL_VOICE,
        maxDurationSeconds,
      };
    }

    // GA shape (SDK v5.20+): session config is nested under `session`, and
    // voice/transcription/turn-detection moved under session.audio.{input,output}
    // — the old top-level beta.realtime.sessions.create() fields (client_secret
    // itself un-nested in the response) no longer exist server-side.
    const clientSecret = await this.openai.getClient().realtime.clientSecrets.create({
      expires_after: { anchor: 'created_at', seconds: CLIENT_SECRET_TTL_SECONDS },
      session: {
        type: 'realtime',
        model: REALTIME_CALL_MODEL,
        instructions: `${company.botConfig?.systemPrompt ?? 'You are a helpful assistant.'}${SEARCH_TOOL_INSTRUCTIONS}`,
        tools: [SEARCH_DOCUMENTS_TOOL],
        audio: {
          input: {
            // Required, not optional: without this the visitor's own turns
            // never become text, and both roles must be persisted as Messages.
            transcription: { model: 'whisper-1' },
            turn_detection: { type: 'server_vad', create_response: true },
          },
          output: {
            voice: REALTIME_CALL_VOICE,
          },
        },
      },
    });

    return {
      mock: false,
      clientSecret: clientSecret.value,
      expiresAt: clientSecret.expires_at,
      threadId: thread._id.toString(),
      model: REALTIME_CALL_MODEL,
      voice: REALTIME_CALL_VOICE,
      maxDurationSeconds,
    };
  }

  async search(input: RealtimeSearchRequestInput): Promise<{ results: SearchResult[] }> {
    const company = await this.embed.resolveCompanyByEmbedKey(input.embedKey);
    if (!company) {
      throw new NotFoundException('Widget not found');
    }
    const thread = await this.resolveCallThread(company._id.toString(), input.threadId, input.visitorId);
    if (!thread) {
      throw new NotFoundException('Call not found');
    }

    if (this.openai.isDevKey()) {
      this.logger.warn(`Returning MOCK search results — isDevKey()=true (company=${company.name})`);
      return { results: [] };
    }

    const vectorStoreId = await this.vectorStore.ensureRealVectorStore(company);
    const page = await this.openai.getClient().vectorStores.search(vectorStoreId, {
      query: input.query,
      max_num_results: 5,
    });

    const results: SearchResult[] = page.data.map((item) => ({
      filename: item.filename,
      score: item.score,
      content: item.content
        .map((chunk) => chunk.text)
        .join('\n')
        .slice(0, 2000),
    }));
    return { results };
  }

  async persistTranscript(
    input: RealtimeTranscriptRequestInput,
  ): Promise<{ messageId: string }> {
    const company = await this.embed.resolveCompanyByEmbedKey(input.embedKey);
    if (!company) {
      throw new NotFoundException('Widget not found');
    }
    const thread = await this.resolveCallThread(company._id.toString(), input.threadId, input.visitorId);
    if (!thread) {
      throw new NotFoundException('Call not found');
    }

    const companyId = company._id.toString();
    const threadId = thread._id.toString();

    try {
      const message = await this.messageModel.create({
        companyId: company._id,
        threadId: thread._id,
        role: input.role,
        content: input.content,
        source: 'call',
        externalTurnId: input.externalTurnId,
      });
      thread.updatedAt = new Date();
      await thread.save();

      // Unlike text widget chat, an in-progress call is higher-stakes for an
      // operator watching the live dashboard — surface it as it happens.
      this.realtime.emitMessageCreated(companyId, threadId, message._id.toString());
      this.realtime.emitThreadUpdated(companyId, threadId);

      return { messageId: message._id.toString() };
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        // Retried POST for a turn we've already persisted — return the
        // existing message id instead of erroring.
        const existing = await this.messageModel.findOne({
          threadId: thread._id,
          externalTurnId: input.externalTurnId,
        });
        if (existing) {
          return { messageId: existing._id.toString() };
        }
      }
      const detail = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Transcript persistence failed: ${detail}`);
      throw new BadRequestException('Failed to persist transcript turn');
    }
  }
}

export interface SearchResult {
  filename: string;
  score: number;
  content: string;
}

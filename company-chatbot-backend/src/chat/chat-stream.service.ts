import { Injectable, Logger } from '@nestjs/common';
import { OpenAiService } from '../openai/openai.service';
import type { ChatRunConfig, ChatStreamChunk } from './chat.types';

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Ports src/lib/chat/stream.ts (the compiled LangGraph graph was dead code in the
// streaming path, so it is dropped — this generator IS the chat engine). Accepts
// an AbortSignal so a disconnected client stops OpenAI token consumption.
@Injectable()
export class ChatStreamService {
  private readonly logger = new Logger(ChatStreamService.name);

  constructor(private readonly openaiService: OpenAiService) {}

  private async *mockStream(config: ChatRunConfig): AsyncGenerator<ChatStreamChunk> {
    const response = config.vectorStoreId.startsWith('dev-vs-')
      ? 'This is a development response. Add a real OPENAI_API_KEY and upload PDF/DOCX documents to get answers grounded in your company knowledge base.'
      : 'I can help answer questions using your company knowledge base. Upload documents on the Documents page, then ask a question here.';

    for (const word of response.split(' ')) {
      yield { type: 'token', content: `${word} ` };
      await sleep(25);
    }
    yield { type: 'usage', usage: { promptTokens: 50, completionTokens: response.split(' ').length } };
  }

  async *run(config: ChatRunConfig, signal?: AbortSignal): AsyncGenerator<ChatStreamChunk> {
    if (this.openaiService.isDevKey()) {
      this.logger.warn(
        `Serving MOCK chat response — isDevKey()=true (vectorStoreId=${config.vectorStoreId})`,
      );
      yield* this.mockStream(config);
      return;
    }
    this.logger.log(`Calling real OpenAI responses.create (model=${config.model})`);

    const openai = this.openaiService.getClient();
    const input = config.messages.map((m) => ({ role: m.role, content: m.content }));

    const stream = await openai.responses.create(
      {
        model: config.model,
        instructions: config.systemPrompt,
        input,
        tools: [{ type: 'file_search', vector_store_ids: [config.vectorStoreId] }],
        temperature: config.temperature,
        stream: true,
      },
      { signal },
    );

    let promptTokens = 0;
    let completionTokens = 0;

    for await (const event of stream) {
      if (event.type === 'response.output_text.delta') {
        yield { type: 'token', content: event.delta };
      }
      if (event.type === 'response.completed') {
        promptTokens = event.response.usage?.input_tokens ?? 0;
        completionTokens = event.response.usage?.output_tokens ?? 0;
      }
    }

    yield { type: 'usage', usage: { promptTokens, completionTokens } };
  }
}
import { getOpenAI, isDevOpenAIKey } from '@/lib/openai';
import type { ChatRunConfig, ChatStreamChunk } from './types';

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function* mockKnowledgeAgentStream(
  config: ChatRunConfig
): AsyncGenerator<ChatStreamChunk> {
  const response =
    config.vectorStoreId.startsWith('dev-vs-')
      ? 'This is a development response. Add a real OPENAI_API_KEY and upload PDF/DOCX documents to get answers grounded in your company knowledge base.'
      : 'I can help answer questions using your company knowledge base. Upload documents on the Documents page, then ask a question here.';

  for (const word of response.split(' ')) {
    yield { type: 'token', content: `${word} ` };
    await sleep(25);
  }

  yield {
    type: 'usage',
    usage: {
      promptTokens: 50,
      completionTokens: response.split(' ').length,
    },
  };
}

export async function* runKnowledgeAgentStream(
  config: ChatRunConfig
): AsyncGenerator<ChatStreamChunk> {
  if (isDevOpenAIKey()) {
    yield* mockKnowledgeAgentStream(config);
    return;
  }

  const openai = getOpenAI();
  const input = config.messages.map((message) => ({
    role: message.role,
    content: message.content,
  }));

  const stream = await openai.responses.create({
    model: config.model,
    instructions: config.systemPrompt,
    input,
    tools: [{ type: 'file_search', vector_store_ids: [config.vectorStoreId] }],
    temperature: config.temperature,
    stream: true,
  });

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

  yield {
    type: 'usage',
    usage: { promptTokens, completionTokens },
  };
}

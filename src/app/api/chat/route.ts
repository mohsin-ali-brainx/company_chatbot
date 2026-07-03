import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth/errors';
import { requireApiAuth } from '@/lib/auth/api';
import { companyResourceFilter } from '@/lib/auth/scope';
import { streamChatGraph } from '@/lib/chat/graph';
import { createSseStream } from '@/lib/chat/sse';
import { CHAT_RATE_LIMIT_MAX, CHAT_RATE_LIMIT_WINDOW_MS } from '@/lib/constants';
import { connectDB } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';
import { buildThreadTitle } from '@/lib/threads/serialize';
import { jsonError, parseBody } from '@/lib/api-response';
import { chatRequestSchema } from '@/lib/validation/chat';
import { ensureRealVectorStore } from '@/lib/vector-store';
import { CompanyModel, MessageModel, ThreadModel } from '@/models';
import {
  emitMessageCreated,
  emitThreadUpdated,
} from '@/lib/socket/emit';

export async function POST(request: Request) {
  try {
    const session = await requireApiAuth();

    const rateLimit = checkRateLimit(
      `chat:${session.companyId}`,
      CHAT_RATE_LIMIT_MAX,
      CHAT_RATE_LIMIT_WINDOW_MS
    );
    if (!rateLimit.allowed) {
      const retryAfter = Math.ceil((rateLimit.resetAt - Date.now()) / 1000);
      return NextResponse.json(
        { error: 'Too many messages. Please wait before sending again.' },
        {
          status: 429,
          headers: { 'Retry-After': String(retryAfter) },
        }
      );
    }

    await connectDB();

    const body = await request.json();
    const parsed = parseBody(chatRequestSchema, body);
    if (parsed instanceof NextResponse) {
      return parsed;
    }

    const threadFilter = companyResourceFilter(session.companyId, parsed.threadId);
    if (!threadFilter) {
      return jsonError('Invalid thread id', 400);
    }

    const [company, thread] = await Promise.all([
      CompanyModel.findById(session.companyId),
      ThreadModel.findOne(threadFilter),
    ]);

    if (!company) {
      return jsonError('Company not found', 404);
    }

    if (!thread) {
      return jsonError('Thread not found', 404);
    }

    const userMessage = await MessageModel.create({
      companyId: session.companyId,
      threadId: thread._id,
      role: 'user',
      content: parsed.message,
    });

    emitMessageCreated(session.companyId, thread._id.toString(), userMessage._id.toString());

    if (thread.title === 'New chat') {
      thread.title = buildThreadTitle(parsed.message);
      await thread.save();
      emitThreadUpdated(session.companyId, thread._id.toString());
    } else {
      thread.updatedAt = new Date();
      await thread.save();
    }

    const history = await MessageModel.find({
      companyId: session.companyId,
      threadId: thread._id,
    })
      .sort({ createdAt: 1 })
      .limit(50);

    const vectorStoreId = await ensureRealVectorStore(company);

    const stream = createSseStream(async (emit) => {
      let assistantText = '';
      let promptTokens = 0;
      let completionTokens = 0;

      for await (const chunk of streamChatGraph({
        systemPrompt: company.botConfig?.systemPrompt ?? 'You are a helpful assistant.',
        model: company.botConfig?.model ?? 'gpt-4.1-mini',
        temperature: company.botConfig?.temperature ?? 0.2,
        vectorStoreId,
        messages: history.map((message) => ({
          role: message.role,
          content: message.content,
        })),
      })) {
        if (chunk.type === 'token') {
          assistantText += chunk.content;
          emit({ type: 'token', content: chunk.content });
        }

        if (chunk.type === 'usage') {
          promptTokens = chunk.usage.promptTokens;
          completionTokens = chunk.usage.completionTokens;
        }
      }

      const assistantMessage = await MessageModel.create({
        companyId: session.companyId,
        threadId: thread._id,
        role: 'assistant',
        content: assistantText,
        promptTokens,
        completionTokens,
      });

      emit({
        type: 'done',
        messageId: assistantMessage._id.toString(),
        usage: { promptTokens, completionTokens },
      });

      emitMessageCreated(
        session.companyId,
        thread._id.toString(),
        assistantMessage._id.toString()
      );
      emitThreadUpdated(session.companyId, thread._id.toString());
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('Chat error:', error);
    return jsonError('Unable to process chat message', 500);
  }
}

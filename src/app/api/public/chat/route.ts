import { NextResponse } from 'next/server';
import { companyResourceFilter } from '@/lib/auth/scope';
import { streamChatGraph } from '@/lib/chat/graph';
import { createSseStream } from '@/lib/chat/sse';
import {
  WIDGET_CHAT_RATE_LIMIT_MAX,
  WIDGET_CHAT_RATE_LIMIT_WINDOW_MS,
} from '@/lib/constants';
import { connectDB } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';
import { buildThreadTitle } from '@/lib/threads/serialize';
import { ensureRealVectorStore } from '@/lib/vector-store';
import { resolveCompanyByEmbedKey } from '@/lib/widget/embed';
import { jsonError, jsonSuccess, parseBody } from '@/lib/api-response';
import { publicChatRequestSchema } from '@/lib/validation/chat';
import { MessageModel, ThreadModel } from '@/models';

// Returning-visitor history: reload a widget conversation on reopen. Scoped by
// embedKey + threadId + visitorId, so a visitor can only read their own thread.
// Same-origin (called from our iframe), so no CORS headers required.
export async function GET(request: Request) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const embedKey = searchParams.get('embedKey') ?? '';
    const threadId = searchParams.get('threadId') ?? '';
    const visitorId = searchParams.get('visitorId') ?? '';

    if (!embedKey || !threadId || !visitorId) {
      return jsonError('Missing required parameters', 400);
    }

    const company = await resolveCompanyByEmbedKey(embedKey);
    if (!company) {
      return jsonError('Widget not found', 404);
    }

    const filter = companyResourceFilter(company._id.toString(), threadId);
    if (!filter) {
      return jsonError('Invalid thread id', 400);
    }

    const thread = await ThreadModel.findOne({ ...filter, source: 'widget', visitorId });
    if (!thread) {
      // Unknown / mismatched thread — return empty rather than leaking existence.
      return jsonSuccess({ messages: [] });
    }

    const messages = await MessageModel.find({ companyId: company._id, threadId: thread._id })
      .sort({ createdAt: 1 })
      .limit(100);

    return jsonSuccess({
      messages: messages.map((message) => ({ role: message.role, content: message.content })),
    });
  } catch (error) {
    console.error('Public chat history error:', error);
    return jsonError('Unable to load conversation', 500);
  }
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return request.headers.get('x-real-ip') ?? 'unknown';
}

// Public, anonymous chat for the embeddable website widget. No cookie/JWT — the
// company is resolved from its public embed key. Called same-origin from our
// /embed iframe, so no CORS handling is required here.
export async function POST(request: Request) {
  try {
    await connectDB();

    const body = await request.json().catch(() => null);
    if (!body) {
      return jsonError('Invalid request body', 400);
    }

    const parsed = parseBody(publicChatRequestSchema, body);
    if (parsed instanceof NextResponse) {
      return parsed;
    }

    const company = await resolveCompanyByEmbedKey(parsed.embedKey);
    if (!company) {
      return jsonError('Widget not found', 404);
    }
    if (company.widgetConfig?.enabled === false) {
      return jsonError('This chat widget is currently disabled', 403);
    }

    const ip = getClientIp(request);
    const rateLimit = checkRateLimit(
      `public-chat:${parsed.embedKey}:${ip}`,
      WIDGET_CHAT_RATE_LIMIT_MAX,
      WIDGET_CHAT_RATE_LIMIT_WINDOW_MS
    );
    if (!rateLimit.allowed) {
      const retryAfter = Math.ceil((rateLimit.resetAt - Date.now()) / 1000);
      return NextResponse.json(
        { error: 'Too many messages. Please wait a moment before sending again.' },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } }
      );
    }

    // Resolve an existing widget thread for this visitor, or start a new one.
    // A stale/foreign threadId silently starts a fresh conversation rather than erroring.
    const companyId = company._id.toString();
    let thread = null;
    if (parsed.threadId) {
      const filter = companyResourceFilter(companyId, parsed.threadId);
      if (filter) {
        thread = await ThreadModel.findOne({ ...filter, source: 'widget' });
      }
    }
    if (!thread) {
      thread = await ThreadModel.create({
        companyId: company._id,
        title: buildThreadTitle(parsed.message),
        source: 'widget',
        visitorId: parsed.visitorId,
      });
    }

    await MessageModel.create({
      companyId: company._id,
      threadId: thread._id,
      role: 'user',
      content: parsed.message,
      source: 'widget',
    });

    thread.updatedAt = new Date();
    await thread.save();

    const history = await MessageModel.find({
      companyId: company._id,
      threadId: thread._id,
    })
      .sort({ createdAt: 1 })
      .limit(50);

    const vectorStoreId = await ensureRealVectorStore(company);
    const threadId = thread._id.toString();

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
        companyId: company._id,
        threadId: thread._id,
        role: 'assistant',
        content: assistantText,
        promptTokens,
        completionTokens,
        source: 'widget',
      });

      emit({
        type: 'done',
        messageId: assistantMessage._id.toString(),
        usage: { promptTokens, completionTokens },
      });
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        // Lets the widget persist the conversation across visitor messages.
        'X-Thread-Id': threadId,
      },
    });
  } catch (error) {
    console.error('Public chat error:', error);
    return jsonError('Unable to process chat message', 500);
  }
}

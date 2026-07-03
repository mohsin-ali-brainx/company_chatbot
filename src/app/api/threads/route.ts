import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth/errors';
import { requireApiAuth } from '@/lib/auth/api';
import { connectDB } from '@/lib/db';
import { toChatThread } from '@/lib/threads/serialize';
import { jsonError, jsonSuccess, parseBody } from '@/lib/api-response';
import { createThreadSchema } from '@/lib/validation/chat';
import { ThreadModel } from '@/models';
import { emitThreadCreated } from '@/lib/socket/emit';

export async function GET() {
  try {
    const session = await requireApiAuth();
    await connectDB();

    // Exclude widget conversations. Uses $ne:'widget' (not ==='dashboard') so that
    // pre-existing threads created before the `source` field existed still appear.
    const threads = await ThreadModel.find({
      companyId: session.companyId,
      source: { $ne: 'widget' },
    })
      .sort({ updatedAt: -1 })
      .limit(100);

    return jsonSuccess({ threads: threads.map(toChatThread) });
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('List threads error:', error);
    return jsonError('Unable to fetch threads', 500);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireApiAuth();
    await connectDB();

    const body = await request.json().catch(() => ({}));
    const parsed = parseBody(createThreadSchema, body);
    if (parsed instanceof NextResponse) {
      return parsed;
    }

    const thread = await ThreadModel.create({
      companyId: session.companyId,
      title: parsed.title ?? 'New chat',
    });

    emitThreadCreated(session.companyId, thread._id.toString());

    return jsonSuccess({ thread: toChatThread(thread) }, 201);
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('Create thread error:', error);
    return jsonError('Unable to create thread', 500);
  }
}

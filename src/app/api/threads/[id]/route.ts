import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/auth/errors';
import { requireApiAuth } from '@/lib/auth/api';
import { companyResourceFilter } from '@/lib/auth/scope';
import { connectDB } from '@/lib/db';
import { toChatMessage, toChatThread } from '@/lib/threads/serialize';
import { jsonError, jsonSuccess, parseBody } from '@/lib/api-response';
import { updateThreadSchema } from '@/lib/validation/chat';
import { MessageModel, ThreadModel } from '@/models';
import { emitThreadDeleted, emitThreadUpdated } from '@/lib/socket/emit';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireApiAuth();
    const { id } = await context.params;
    await connectDB();

    const threadFilter = companyResourceFilter(session.companyId, id);
    if (!threadFilter) {
      return jsonError('Invalid thread id', 400);
    }

    const thread = await ThreadModel.findOne(threadFilter);
    if (!thread) {
      return jsonError('Thread not found', 404);
    }

    const messages = await MessageModel.find({
      companyId: session.companyId,
      threadId: thread._id,
    }).sort({ createdAt: 1 });

    return jsonSuccess({
      thread: toChatThread(thread),
      messages: messages.map(toChatMessage),
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('Get thread error:', error);
    return jsonError('Unable to fetch thread', 500);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireApiAuth();
    const { id } = await context.params;
    await connectDB();

    const body = await request.json();
    const parsed = parseBody(updateThreadSchema, body);
    if (parsed instanceof NextResponse) {
      return parsed;
    }

    const threadFilter = companyResourceFilter(session.companyId, id);
    if (!threadFilter) {
      return jsonError('Invalid thread id', 400);
    }

    const thread = await ThreadModel.findOneAndUpdate(
      threadFilter,
      { title: parsed.title },
      { new: true }
    );

    if (!thread) {
      return jsonError('Thread not found', 404);
    }

    emitThreadUpdated(session.companyId, thread._id.toString());

    return jsonSuccess({ thread: toChatThread(thread) });
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('Update thread error:', error);
    return jsonError('Unable to update thread', 500);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireApiAuth();
    const { id } = await context.params;
    await connectDB();

    const threadFilter = companyResourceFilter(session.companyId, id);
    if (!threadFilter) {
      return jsonError('Invalid thread id', 400);
    }

    const thread = await ThreadModel.findOne(threadFilter);
    if (!thread) {
      return jsonError('Thread not found', 404);
    }

    await MessageModel.deleteMany({ companyId: session.companyId, threadId: thread._id });
    await thread.deleteOne();

    emitThreadDeleted(session.companyId, id);

    return jsonSuccess({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(error.message, error.status);
    }
    console.error('Delete thread error:', error);
    return jsonError('Unable to delete thread', 500);
  }
}

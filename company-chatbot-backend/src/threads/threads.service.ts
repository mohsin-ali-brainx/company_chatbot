import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MESSAGE_MODEL, type MessageDocument } from '../database/schemas/message.schema';
import { THREAD_MODEL, type ThreadDocument } from '../database/schemas/thread.schema';
import { companyResourceFilter } from '../common/scope/company-scope.util';
import { RealtimeService } from '../realtime/realtime.service';
import { toChatMessage, toChatThread } from './thread.serializer';
import type { CreateThreadInput, UpdateThreadInput } from '../validation/chat.schema';
import type { ThreadDetailResponse, ThreadsResponse } from '../common/types/dto';

@Injectable()
export class ThreadsService {
  constructor(
    @InjectModel(THREAD_MODEL) private readonly threadModel: Model<ThreadDocument>,
    @InjectModel(MESSAGE_MODEL) private readonly messageModel: Model<MessageDocument>,
    private readonly realtime: RealtimeService,
  ) {}

  async list(companyId: string): Promise<ThreadsResponse> {
    // Explicit allowlist (not $ne:'widget') so a future non-dashboard source
    // doesn't silently leak into the operator inbox the way 'call' would have
    // under the old $ne check — 'call' threads are intentionally included
    // here, unlike 'widget' ones. `null` keeps pre-migration threads (created
    // before `source` existed) visible, same as the old $ne check did.
    const threads = await this.threadModel
      .find({ companyId, source: { $in: ['dashboard', 'call', null] } })
      .sort({ updatedAt: -1 })
      .limit(100);
    return { threads: threads.map(toChatThread) };
  }

  async create(companyId: string, input: CreateThreadInput) {
    const thread = await this.threadModel.create({
      companyId,
      title: input.title ?? 'New chat',
    });
    this.realtime.emitThreadCreated(companyId, thread._id.toString());
    return { thread: toChatThread(thread) };
  }

  async getById(companyId: string, id: string): Promise<ThreadDetailResponse> {
    const filter = companyResourceFilter(companyId, id);
    if (!filter) {
      throw new BadRequestException('Invalid thread id');
    }
    const thread = await this.threadModel.findOne(filter);
    if (!thread) {
      throw new NotFoundException('Thread not found');
    }
    const messages = await this.messageModel
      .find({ companyId, threadId: thread._id })
      .sort({ createdAt: 1 });
    return { thread: toChatThread(thread), messages: messages.map(toChatMessage) };
  }

  async update(companyId: string, id: string, input: UpdateThreadInput) {
    const filter = companyResourceFilter(companyId, id);
    if (!filter) {
      throw new BadRequestException('Invalid thread id');
    }
    const thread = await this.threadModel.findOneAndUpdate(
      filter,
      { title: input.title },
      { new: true },
    );
    if (!thread) {
      throw new NotFoundException('Thread not found');
    }
    this.realtime.emitThreadUpdated(companyId, thread._id.toString());
    return { thread: toChatThread(thread) };
  }

  async remove(companyId: string, id: string) {
    const filter = companyResourceFilter(companyId, id);
    if (!filter) {
      throw new BadRequestException('Invalid thread id');
    }
    const thread = await this.threadModel.findOne(filter);
    if (!thread) {
      throw new NotFoundException('Thread not found');
    }
    await this.messageModel.deleteMany({ companyId, threadId: thread._id });
    await thread.deleteOne();
    this.realtime.emitThreadDeleted(companyId, id);
    return { success: true };
  }
}
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  createThreadSchema,
  updateThreadSchema,
  type CreateThreadInput,
  type UpdateThreadInput,
} from '../validation/chat.schema';
import type { JwtPayload } from '../common/types/jwt-payload';
import { ThreadsService } from './threads.service';

@Controller('threads')
@UseGuards(JwtAuthGuard)
export class ThreadsController {
  constructor(private readonly threads: ThreadsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.threads.list(user.companyId);
  }

  @Post()
  @HttpCode(201)
  create(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(createThreadSchema)) body: CreateThreadInput,
  ) {
    return this.threads.create(user.companyId, body);
  }

  @Get(':id')
  getById(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.threads.getById(user.companyId, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateThreadSchema)) body: UpdateThreadInput,
  ) {
    return this.threads.update(user.companyId, id, body);
  }

  @Delete(':id')
  remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.threads.remove(user.companyId, id);
  }
}
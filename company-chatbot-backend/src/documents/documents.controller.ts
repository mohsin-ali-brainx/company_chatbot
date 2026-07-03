import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtPayload } from '../common/types/jwt-payload';
import { DocumentsService } from './documents.service';
import { MAX_DOCUMENT_SIZE_BYTES, validateDocumentFile } from './document.validation';

@Controller('documents')
@UseGuards(JwtAuthGuard)
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload) {
    return this.documents.list(user.companyId);
  }

  @Post()
  @HttpCode(201)
  // memoryStorage (default) gives file.buffer; the limit rejects oversize uploads
  // before fully buffering. Field name 'file' matches the current frontend.
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_DOCUMENT_SIZE_BYTES } }))
  upload(@CurrentUser() user: JwtPayload, @UploadedFile() file?: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('File is required');
    }
    const error = validateDocumentFile(file);
    if (error) {
      throw new BadRequestException(error);
    }
    return this.documents.upload(user.companyId, {
      buffer: file.buffer,
      filename: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    });
  }

  @Delete(':id')
  remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.documents.remove(user.companyId, id);
  }
}
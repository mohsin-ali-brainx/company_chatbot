import { BadRequestException, PipeTransform } from '@nestjs/common';
import type { ZodSchema } from 'zod';

// Reuses the existing Zod schemas verbatim. On failure it produces the SAME
// error message shape the Next app returned (`parseBody` joined messages with
// ", "), surfaced as `{ error: message }` via AllExceptionsFilter.
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodSchema<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const message = result.error.errors.map((e) => e.message).join(', ');
      throw new BadRequestException(message);
    }
    return result.data;
  }
}
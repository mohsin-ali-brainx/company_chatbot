import { NextResponse } from 'next/server';
import type { ZodSchema } from 'zod';

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function jsonSuccess<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function parseBody<T>(schema: ZodSchema<T>, body: unknown): T | NextResponse {
  const result = schema.safeParse(body);
  if (!result.success) {
    const message = result.error.errors.map((e) => e.message).join(', ');
    return jsonError(message, 400);
  }
  return result.data;
}

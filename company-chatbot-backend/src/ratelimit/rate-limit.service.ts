import { Injectable } from '@nestjs/common';

// Ported from src/lib/rate-limit.ts — in-memory token bucket. The check(key,...)
// interface is preserved so a Redis-backed store can drop in later without
// touching callers. NOTE: per-process — limits are per-instance if scaled out.
type RateLimitEntry = { count: number; resetAt: number };

export type RateLimitResult =
  | { allowed: true; remaining: number; resetAt: number }
  | { allowed: false; remaining: 0; resetAt: number };

@Injectable()
export class RateLimitService {
  private readonly buckets = new Map<string, RateLimitEntry>();

  check(key: string, limit: number, windowMs: number): RateLimitResult {
    const now = Date.now();
    const entry = this.buckets.get(key);

    if (!entry || entry.resetAt <= now) {
      const resetAt = now + windowMs;
      this.buckets.set(key, { count: 1, resetAt });
      return { allowed: true, remaining: limit - 1, resetAt };
    }

    if (entry.count >= limit) {
      return { allowed: false, remaining: 0, resetAt: entry.resetAt };
    }

    entry.count += 1;
    this.buckets.set(key, entry);
    return { allowed: true, remaining: limit - entry.count, resetAt: entry.resetAt };
  }
}
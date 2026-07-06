import { Injectable, OnModuleDestroy } from '@nestjs/common';

// Ported from src/lib/rate-limit.ts — in-memory token bucket. The check(key,...)
// interface is preserved so a Redis-backed store can drop in later without
// touching callers. NOTE: per-process — limits are per-instance if scaled out.
type RateLimitEntry = { count: number; resetAt: number };

export type RateLimitResult =
  | { allowed: true; remaining: number; resetAt: number }
  | { allowed: false; remaining: 0; resetAt: number };

// Expired entries are only reset-on-read, never deleted — without a sweep the
// Map grows unbounded (one entry per unique key ever seen), which is a memory
// leak / exhaustion vector especially once IPs are spoofable inputs.
const SWEEP_INTERVAL_MS = 60_000;

@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private readonly buckets = new Map<string, RateLimitEntry>();
  private readonly sweepTimer: NodeJS.Timeout;

  constructor() {
    this.sweepTimer = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);
    this.sweepTimer.unref?.();
  }

  onModuleDestroy() {
    clearInterval(this.sweepTimer);
  }

  private sweep() {
    const now = Date.now();
    for (const [key, entry] of this.buckets) {
      if (entry.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }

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
    return {
      allowed: true,
      remaining: limit - entry.count,
      resetAt: entry.resetAt,
    };
  }
}

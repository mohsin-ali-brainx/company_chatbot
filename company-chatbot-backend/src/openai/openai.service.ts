import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type { Env } from '../config/env.validation';

// Ports src/lib/openai.ts + src/lib/openai-config.ts. The client is created
// lazily (dev mode may have no key at all). isDevOpenAIKey is computed once.
@Injectable()
export class OpenAiService {
  private readonly logger = new Logger(OpenAiService.name);
  private client: OpenAI | null = null;
  private readonly apiKey?: string;
  private readonly vectorBackend: string;
  private readonly devMode: boolean;

  constructor(private readonly config: ConfigService<Env, true>) {
    this.apiKey = this.config.get('OPENAI_API_KEY', { infer: true });
    this.vectorBackend = this.config.get('VECTOR_BACKEND', { infer: true });
    this.devMode = !this.apiKey || this.apiKey === 'sk-test' || this.apiKey.startsWith('sk-test');

    // Masked, not the secret itself — enough to confirm on a running process
    // (e.g. via `pm2 logs`) exactly what key value it actually resolved,
    // without leaking the key into logs.
    const keyPreview = this.apiKey
      ? `${this.apiKey.slice(0, 7)}...${this.apiKey.slice(-4)} (len ${this.apiKey.length})`
      : '<empty>';
    this.logger.log(`OPENAI_API_KEY resolved: ${keyPreview}, devMode=${this.devMode}`);

    if (this.devMode) {
      this.logger.warn('OpenAI running in DEV mode (missing/sk-test key) — responses are mocked.');
    }
  }

  /** True when no real key is configured — callers short-circuit to mock paths. */
  isDevKey(): boolean {
    return this.devMode;
  }

  getVectorBackend(): string {
    return this.vectorBackend;
  }

  getClient(): OpenAI {
    if (!this.client) {
      if (!this.apiKey) {
        throw new Error('OPENAI_API_KEY is not defined');
      }
      this.client = new OpenAI({ apiKey: this.apiKey });
    }
    return this.client;
  }
}
import { Controller, Get } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { OpenAiService } from '../openai/openai.service';

interface HealthResponse {
  status: 'ok';
  timestamp: string;
  services: {
    database: 'connected' | 'disconnected' | 'unknown';
    vectorBackend: string;
  };
}

// Ports src/app/api/health/route.ts. Mounted outside the /api prefix (see main.ts).
@Controller('health')
export class HealthController {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly openai: OpenAiService,
  ) {}

  @Get()
  check(): HealthResponse {
    // readyState 1 === connected.
    const database = this.connection.readyState === 1 ? 'connected' : 'disconnected';
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        database,
        vectorBackend: this.openai.getVectorBackend(),
      },
    };
  }
}
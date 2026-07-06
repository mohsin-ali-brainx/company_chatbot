import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection, ConnectionStates } from 'mongoose';
import { OpenAiService } from '../openai/openai.service';

interface HealthResponse {
  status: 'ok';
  timestamp: string;
  services: {
    database: 'connected';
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
    // readyState 1 === connected. Throw 503 (rather than 200 with a nested
    // "disconnected" field) so LB/k8s liveness probes correctly treat a DB-down
    // instance as unhealthy.
    if (this.connection.readyState !== ConnectionStates.connected) {
      throw new ServiceUnavailableException('Database is unavailable');
    }
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        database: 'connected',
        vectorBackend: this.openai.getVectorBackend(),
      },
    };
  }
}

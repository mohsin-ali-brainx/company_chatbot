import { connectDB } from '@/lib/db';
import { getVectorBackend } from '@/lib/openai';
import { jsonSuccess } from '@/lib/api-response';
import type { HealthResponse } from '@/types';

export async function GET() {
  let database: HealthResponse['services']['database'] = 'unknown';

  try {
    await connectDB();
    database = 'connected';
  } catch {
    database = 'disconnected';
  }

  const payload: HealthResponse = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    services: {
      database,
      vectorBackend: getVectorBackend(),
    },
  };

  return jsonSuccess(payload);
}

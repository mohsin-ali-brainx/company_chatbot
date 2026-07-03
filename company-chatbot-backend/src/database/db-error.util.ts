// Ported from src/lib/db.ts — used to map a down database to a 503 instead of 500.
export function isDatabaseConnectionError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return (
    error.name === 'MongooseServerSelectionError' ||
    error.name === 'MongoServerSelectionError' ||
    error.message.includes('ECONNREFUSED') ||
    error.message.includes('MongoServerSelectionError')
  );
}

export function getDatabaseErrorMessage(): string {
  return 'Database is unavailable. Start MongoDB on localhost:27017 or update MONGODB_URI.';
}
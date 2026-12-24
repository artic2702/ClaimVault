import 'dotenv/config';

/**
 * Same server as DATABASE_URL, but always the claimvault_test database.
 * Tests delete rows, so they must never be able to reach the dev database.
 */
export function testDatabaseUrl(): string {
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL is not set (see .env.example)');
  const url = new URL(base);
  url.pathname = '/claimvault_test';
  return url.toString();
}

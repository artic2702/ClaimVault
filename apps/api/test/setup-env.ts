import { testDatabaseUrl } from './test-database.js';

// Runs before the app is imported. ConfigModule does not override variables
// that are already set, so the app connects to the test database.
process.env.DATABASE_URL = testDatabaseUrl();

// Another Redis database, so a running dev API never takes the tests' jobs.
const redisUrl = new URL(process.env.REDIS_URL!);
redisUrl.pathname = '/1';
process.env.REDIS_URL = redisUrl.toString();

// The receipt tests run a stand-in here, never the real OCR service.
process.env.OCR_URL = 'http://127.0.0.1:48123';

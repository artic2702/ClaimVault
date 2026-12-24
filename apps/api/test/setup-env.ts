import { testDatabaseUrl } from './test-database.js';

// Runs before the app is imported. ConfigModule does not override variables
// that are already set, so the app connects to the test database.
process.env.DATABASE_URL = testDatabaseUrl();

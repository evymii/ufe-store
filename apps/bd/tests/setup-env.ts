// Test environment — loaded before any app module (env is validated at import time).
process.env.NODE_ENV = "test";
process.env.DATABASE_URL ??= "postgresql://macbook@localhost:5432/ums_test?schema=public";
process.env.TEST_DATABASE_URL && (process.env.DATABASE_URL = process.env.TEST_DATABASE_URL);
// Never fall through to the dev database's direct URL (Neon) from .env.
process.env.DIRECT_URL = process.env.DATABASE_URL;
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-0123456789";
process.env.STORAGE_DIR = "storage-test";
process.env.ASSET_BASE_URL = "http://assets.test";
process.env.ARCHIVE_DIR = "storage-test-archive";

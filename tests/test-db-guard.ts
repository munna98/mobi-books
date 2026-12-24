/**
 * Safety guard for destructive test suites that TRUNCATE database tables.
 * Refuses to run unless ALLOW_DESTRUCTIVE_TESTS=true AND the target database
 * is a local/dedicated test database (not a remote/production DB).
 */
export function assertSafeTestDatabase(): void {
  if (process.env.TEST_DATABASE_URL) {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SAFETY ABORT: Refusing to run destructive tests when NODE_ENV=production."
    );
  }

  if (process.env.ALLOW_DESTRUCTIVE_TESTS !== "true") {
    throw new Error(
      "SAFETY ABORT: Destructive tests (TRUNCATE) are locked down. " +
        "Use a dedicated test database (.env.test) with ALLOW_DESTRUCTIVE_TESTS=true."
    );
  }

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error("SAFETY ABORT: DATABASE_URL is not set.");
  }

  let host = "";
  try {
    host = new URL(dbUrl).hostname.toLowerCase();
  } catch {
    throw new Error("SAFETY ABORT: Could not parse DATABASE_URL hostname.");
  }

  const isLocalHost =
    host === "localhost" || host === "127.0.0.1" || host === "::1";

  if (!isLocalHost && process.env.ALLOW_REMOTE_TEST_DB !== "true") {
    throw new Error(
      `SAFETY ABORT: Refusing to TRUNCATE remote database "${host}". ` +
        "Point TEST_DATABASE_URL to a local test database (or set ALLOW_REMOTE_TEST_DB=true explicitly for a dedicated staging/test DB)."
    );
  }
}

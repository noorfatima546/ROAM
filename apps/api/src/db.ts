// ROAM database access.
//
// Which backend is used is decided by DATABASE_URL — never by whether a
// Prisma client happens to be generated:
//
//   DATABASE_URL=postgresql://... / postgres://...
//     Production (Postgres). The generated Prisma client is required. If it
//     cannot be constructed (e.g. `prisma generate` was never run against
//     prisma/schema.postgres.prisma), startup FAILS FAST with a clear error.
//     It must never silently fall back to the local JSON store in
//     production — that would serve an empty database and lose writes.
//
//   DATABASE_URL unset, or a file:./dev.db SQLite URL
//     Local dev. If a generated client exists AND DATABASE_URL is a file:
//     URL, the real Prisma client (SQLite) is used; otherwise the API runs
//     on the file-backed local JSON store in ./store.ts (dev.db.json).
//     Nothing here downloads or points at engine binaries.
//
// `prisma` is typed `any` so every existing route file compiles unchanged
// against either backend.
import { localStore } from "./store";

export let prismaReady = false;
export let dbMode: "prisma" | "local-store" = "local-store";

const databaseUrl = process.env.DATABASE_URL || "";

export function isPostgres(): boolean {
  return databaseUrl.startsWith("postgres://") || databaseUrl.startsWith("postgresql://");
}

function loadGeneratedClient(): any {
  // Dynamic require: a static `import { PrismaClient }` would fail the
  // build outright when the client was never generated.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require("@prisma/client");
  const Client = mod && mod.PrismaClient;
  if (typeof Client !== "function") throw new Error("PrismaClient export missing");
  // Construction throws ("did not initialize yet") when `prisma generate`
  // was never run.
  return new Client();
}

export const prisma: any = (() => {
  if (isPostgres()) {
    // Production: no silent fallback to the local JSON store.
    try {
      const client = loadGeneratedClient();
      prismaReady = true;
      dbMode = "prisma";
      return client;
    } catch (err) {
      throw new Error(
        "ROAM API: DATABASE_URL is a Postgres URL but the Prisma client could not be constructed. " +
          "Run: npx prisma generate --schema prisma/schema.postgres.prisma " +
          "&& npx prisma db push --schema prisma/schema.postgres.prisma " +
          `(original error: ${err instanceof Error ? err.message : String(err)})`,
      );
    }
  }

  // Local dev: real Prisma client only for an explicit SQLite file: URL.
  if (databaseUrl.startsWith("file:")) {
    try {
      const client = loadGeneratedClient();
      prismaReady = true;
      dbMode = "prisma";
      return client;
    } catch {
      // Fall through to the local JSON store.
    }
  }

  prismaReady = false;
  dbMode = "local-store";
  return localStore;
})();

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

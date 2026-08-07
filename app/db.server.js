import { PrismaClient } from "@prisma/client";

// On serverless (Vercel), each function instance opens its own connection
// pool. Prisma's default pool size (5) per instance quickly exhausts Neon's
// pgbouncer connection limit once more than a couple of instances are warm
// at once, so each instance is kept to a single connection here, and
// pgbouncer=true disables prepared statements (unsupported in pgbouncer's
// transaction pooling mode, which Neon's pooled URL uses).
function pooledDatabaseUrl() {
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set("pgbouncer", "true");
  url.searchParams.set("connection_limit", "1");
  return url.toString();
}

function createPrismaClient() {
  return new PrismaClient({
    datasources: { db: { url: pooledDatabaseUrl() } },
  });
}

if (process.env.NODE_ENV !== "production") {
  if (!global.prismaGlobal) {
    global.prismaGlobal = createPrismaClient();
  }
}

const prisma = global.prismaGlobal ?? createPrismaClient();

export default prisma;

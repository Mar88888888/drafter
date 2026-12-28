import type { PoolConfig } from 'pg';

/** DATABASE_URL if it is set, otherwise the database that compose.yaml starts. */
export function connectionConfig(env: NodeJS.ProcessEnv): PoolConfig {
  if (env['DATABASE_URL']) return { connectionString: env['DATABASE_URL'] };
  // Like compose.yaml, an empty value counts as unset.
  return {
    host: '127.0.0.1',
    port: Number(env['POSTGRES_PORT'] || 5432),
    user: env['POSTGRES_USER'] || 'drafter',
    password: env['POSTGRES_PASSWORD'] || 'drafter',
    database: env['POSTGRES_DB'] || 'drafter',
  };
}

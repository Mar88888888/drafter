import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { AppModule } from './app.module.ts';
import { MIGRATIONS_FOLDER } from './db/database.ts';

const pool = new pg.Pool({
  connectionString:
    process.env['DATABASE_URL'] ?? 'postgres://drafter:drafter@127.0.0.1:5432/drafter',
});
// An idle connection that drops, for example when Postgres restarts, must not stop the API.
pool.on('error', (error) => console.error(error));
const database = drizzle(pool);
await migrate(database, { migrationsFolder: MIGRATIONS_FOLDER });

const app = await NestFactory.create(AppModule.forRoot(database));
app.enableShutdownHooks();
await app.listen(Number(process.env['PORT'] ?? 3000));

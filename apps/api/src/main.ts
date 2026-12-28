import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { AppModule } from './app.module.ts';
import { connectionConfig } from './db/connection.ts';
import { MIGRATIONS_FOLDER } from './db/database.ts';

const pool = new pg.Pool(connectionConfig(process.env));
// An idle connection that drops, for example when Postgres restarts, must not stop the API.
pool.on('error', (error) => console.error(error));
const database = drizzle(pool);
await migrate(database, { migrationsFolder: MIGRATIONS_FOLDER });

// Open pages hold a connection each, which would otherwise keep the API from stopping or restarting.
const app = await NestFactory.create(AppModule.forRoot(database), { forceCloseConnections: true });
app.enableShutdownHooks();
await app.listen(Number(process.env['PORT'] ?? 3000));

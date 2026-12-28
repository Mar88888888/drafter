import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { AppModule } from './app.module.ts';

const client = new PGlite();
let app: INestApplication;

beforeAll(async () => {
  app = await NestFactory.create(AppModule.forRoot(drizzle(client)), { logger: false });
  await app.listen(0, '127.0.0.1');
});

afterAll(async () => {
  await app.close();
  await client.close();
});

it('GET /health reports that the API is up', async () => {
  const response = await fetch(`${await app.getUrl()}/health`);

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
});

import { describe, expect, it } from 'vitest';
import { connectionConfig } from './connection.ts';

describe('connectionConfig', () => {
  it('matches the defaults of compose.yaml when nothing is set', () => {
    expect(connectionConfig({})).toEqual({
      host: '127.0.0.1',
      port: 5432,
      user: 'drafter',
      password: 'drafter',
      database: 'drafter',
    });
  });

  it('follows the values that Docker Compose uses', () => {
    const env = {
      POSTGRES_PORT: '5433',
      POSTGRES_USER: 'alex',
      POSTGRES_PASSWORD: 'p@ss/word',
      POSTGRES_DB: 'game',
    };

    expect(connectionConfig(env)).toEqual({
      host: '127.0.0.1',
      port: 5433,
      user: 'alex',
      password: 'p@ss/word',
      database: 'game',
    });
  });

  it('prefers DATABASE_URL', () => {
    const url = 'postgres://someone:secret@db.example:6000/other';

    expect(connectionConfig({ DATABASE_URL: url, POSTGRES_PORT: '5433' })).toEqual({
      connectionString: url,
    });
  });
});

import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS_DIR, pendingMigrations, selectMigrationFiles } from './migrations';

describe('selectMigrationFiles', () => {
  it('keeps only .sql files and sorts them by prefix', () => {
    expect(selectMigrationFiles(['010_c.sql', 'README.md', '002_b.sql', '001_a.sql'])).toEqual([
      '001_a.sql',
      '002_b.sql',
      '010_c.sql',
    ]);
  });

  it('rejects badly named migration files', () => {
    expect(() => selectMigrationFiles(['1_short.sql'])).toThrow(/Invalid migration file name/);
    expect(() => selectMigrationFiles(['003_Has-Caps.sql'])).toThrow(/Invalid migration file name/);
  });

  it('accepts every file in the real migrations folder', () => {
    const files = selectMigrationFiles(readdirSync(MIGRATIONS_DIR));
    expect(files[0]).toBe('001_initial_schema.sql');
  });
});

describe('pendingMigrations', () => {
  it('returns files not yet applied, preserving order', () => {
    const all = ['001_a.sql', '002_b.sql', '003_c.sql'];
    expect(pendingMigrations(all, new Set(['001_a.sql']))).toEqual(['002_b.sql', '003_c.sql']);
  });

  it('returns nothing when everything is applied', () => {
    expect(pendingMigrations(['001_a.sql'], new Set(['001_a.sql']))).toEqual([]);
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

/**
 * Minimal DB interface shared by the whole app.
 * Built on Node's built-in `node:sqlite` (no native addon needed).
 * All statement methods are synchronous — the app is single-process and
 * queries are indexed, so this is fast and avoids callback complexity.
 */
export interface Stmt {
  run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
}

export interface Db {
  prepare(sql: string): Stmt;
  exec(sql: string): void;
  close(): void;
}

let _db: Db | null = null;

export function getDb(): Db {
  if (_db) return _db;
  const file = config.databaseFile;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file) as unknown as Db;
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  _db = db;
  return db;
}

/** Simple synchronous transaction helper. */
export function tx<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** SQLite rejects `undefined` — normalise to null so inserts never blow up. */
export const val = (v: unknown): string | number | bigint | null =>
  v === undefined ? null : (v as string | number | bigint | null);

export const bool = (v: boolean | undefined | null) => (v ? 1 : 0);

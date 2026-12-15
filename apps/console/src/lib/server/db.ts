/**
 * The console's database: PGlite, kept in `.data/` beside the app, so polls
 * and sign-ins survive a restart. The engine runs on it with the same
 * Postgres storage an app would use on a real server.
 */
import { mkdirSync } from 'node:fs'
import { building } from '$app/environment'
import { Engine, ensureTables, postgresStore } from '@atpoll/engine'
import { PGlite } from '@electric-sql/pglite'

/**
 * One database per process. PGlite damages its folder if two open it at once,
 * or if the process ends without closing it, so: a build never opens it (it
 * gets an empty one in memory); the dev server's reloads of this module reuse
 * the one already open; and stopping the server closes it first.
 */
const open = (globalThis as { consoleDb?: PGlite }).consoleDb
const db = open ?? (building ? new PGlite() : (mkdirSync('.data', { recursive: true }), new PGlite('.data/pglite')))
if (!open && !building) {
  ;(globalThis as { consoleDb?: PGlite }).consoleDb = db
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => void db.close().finally(() => process.exit(0)))
  }
}

/** Resolves once the tables exist. */
export const ready = (async () => {
  await ensureTables(db)
  await db.query(`
    CREATE TABLE IF NOT EXISTS console_kv (
      store text NOT NULL,
      key   text NOT NULL,
      value jsonb NOT NULL,
      PRIMARY KEY (store, key)
    )`)
})()

export const store = postgresStore(db)
export const engine = new Engine({ store })

/** A small key-value store, for sign-in state, sessions and the firehose cursor. */
export function kv<T>(name: string) {
  return {
    async get(key: string): Promise<T | undefined> {
      const { rows } = await db.query<{ value: T }>('SELECT value FROM console_kv WHERE store = $1 AND key = $2', [name, key])
      return rows[0]?.value
    },
    async set(key: string, value: T): Promise<void> {
      await db.query(
        'INSERT INTO console_kv (store, key, value) VALUES ($1, $2, $3) ON CONFLICT (store, key) DO UPDATE SET value = $3',
        [name, key, JSON.stringify(value)],
      )
    },
    async del(key: string): Promise<void> {
      await db.query('DELETE FROM console_kv WHERE store = $1 AND key = $2', [name, key])
    },
  }
}

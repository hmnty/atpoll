/**
 * The console's database: PGlite, kept in `.data/` beside the app, so polls
 * and sign-ins survive a restart. The engine runs on it with the same
 * Postgres storage an app would use on a real server.
 */
import { mkdirSync } from 'node:fs'
import { Engine, ensureTables, postgresStore } from '@atpoll/engine'
import { PGlite } from '@electric-sql/pglite'

mkdirSync('.data', { recursive: true })
const db = new PGlite('.data/pglite')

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

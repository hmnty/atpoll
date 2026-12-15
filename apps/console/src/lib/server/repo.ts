/**
 * Writing polls, answers and results to the signed-in person's own repo, then
 * taking a poll or answer straight into the engine, so the page shows it at once. The firehose
 * brings the same record a moment later; taking it in twice is harmless.
 */
import { NSID } from '@atpoll/lexicons'
import { engine } from './db.js'
import { oauth } from './oauth.js'

type Written = { uri: string; cid: string }

/** Create (no rkey) or replace a record in `did`'s repo, and take it in. */
export async function write(did: string, collection: string, record: Record<string, unknown>, rkey?: string): Promise<Written> {
  const session = await oauth.restore(did)
  const method = rkey ? 'com.atproto.repo.putRecord' : 'com.atproto.repo.createRecord'
  const res = await session.fetchHandler(`/xrpc/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ repo: did, collection, record, validate: false, ...(rkey ? { rkey } : {}) }),
  })
  if (!res.ok) throw new Error(`${method} failed: ${res.status} ${(await res.text()).slice(0, 200)}`)
  const written = (await res.json()) as Written
  // Published results are for other apps; the engine counts for itself.
  if (collection === NSID.results) return written
  const taken = await engine.ingest({ action: 'update', did, collection, rkey: written.uri.split('/').at(-1)!, cid: written.cid, record })
  if (!taken.indexed) throw new Error(collection === NSID.survey ? `That poll doesn’t fit the standard: ${taken.reason}` : `That vote doesn’t fit this poll: ${taken.reason}`)
  return written
}

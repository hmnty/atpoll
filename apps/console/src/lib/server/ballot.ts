/**
 * Private ballots, for polls for chosen people: a space in the owner's repo
 * that nobody else reads or writes. The console checks who's answering from
 * their sign-in, then records the answer in the ballot through the owner's
 * sign-in, naming who gave it. So the people answering are never asked for
 * any space permission: only the owner is, for their own ballots.
 */
import { NSID } from '@atpoll/lexicons'
import { engine } from './db.js'
import { oauth } from './oauth.js'

async function call<T>(did: string, method: string, body: unknown): Promise<T> {
  const session = await oauth.restore(did)
  const res = await session.fetchHandler(`/xrpc/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const out = (await res.json().catch(() => ({}))) as T & { error?: string; message?: string }
  if (!res.ok) throw new BallotError(method, res.status, out.error, out.message)
  return out
}

export class BallotError extends Error {
  constructor(
    readonly method: string,
    readonly status: number,
    readonly code?: string,
    detail?: string,
  ) {
    super(`${method}: ${status} ${code ?? ''} ${detail ?? ''}`.trim())
  }
  /** The owner's host doesn't do spaces yet, or turned the request down as unknown. */
  get unsupported() {
    return this.status === 404 || this.status === 501 || this.code === 'MethodNotImplemented'
  }
}

/** A new, empty ballot in `did`'s repo, closed to everyone else. */
export async function createBallot(did: string): Promise<string> {
  const skey = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const made = await call<{ space: string }>(did, 'com.atproto.space.createSpace', {
    spaceType: NSID.ballot,
    skey,
    policy: { $type: 'com.atproto.memberspace.policy', publicRead: false, publicWrite: false },
  })
  return made.space
}

/**
 * Records `respondent`'s answer in `owner`'s ballot, under the respondent's
 * DID, and takes it in. The caller has checked they may answer. Throws
 * OwnerAway when the console no longer holds the owner's sign-in.
 */
export async function recordInBallot(owner: string, respondent: string, space: string, answer: Record<string, unknown>): Promise<void> {
  if (!(await oauth.restore(owner).then(() => true, () => false))) throw new OwnerAway()
  const record = { ...answer, respondent }
  const written = await call<{ uri: string; cid: string }>(owner, 'com.atproto.space.putRecord', {
    space,
    repo: owner,
    collection: NSID.response,
    rkey: respondent,
    record,
  })
  const taken = await engine.ingest({ action: 'update', did: owner, collection: NSID.response, rkey: respondent, cid: written.cid, record, space })
  if (!taken.indexed) throw new Error(`That answer doesn’t fit this poll: ${taken.reason}`)
}

/** The poll's owner needs to sign in to the console again before it can take answers. */
export class OwnerAway extends Error {}

/**
 * Private ballots, for polls for chosen people: a space in the owner's repo,
 * governed by a member list (memberspace). The engine keeps the list to the
 * chosen people; each of them writes their answer into the ballot from their
 * own sign-in; only the owner reads the ballot. The console needs no public
 * address for this, unlike a managed space, whose PDS would call it.
 */
import { type BallotMembers, createHttpSpaceReader } from '@atpoll/engine'
import { BALLOT_KEY, NSID } from '@atpoll/lexicons'
import { engine } from './db.js'
import { oauth } from './oauth.js'

async function call<T>(did: string, method: string, opts: { params?: Record<string, string>; body?: unknown }): Promise<T> {
  const session = await oauth.restore(did)
  const q = opts.params ? `?${new URLSearchParams(opts.params)}` : ''
  const res = await session.fetchHandler(`/xrpc/${method}${q}`, {
    method: opts.body === undefined ? 'GET' : 'POST',
    ...(opts.body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(opts.body) }),
  })
  const body = (await res.json().catch(() => ({}))) as T & { error?: string; message?: string }
  if (!res.ok) throw new BallotError(method, res.status, body.error, body.message)
  return body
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
  /** The person's host doesn't do spaces yet, or turned the request down as unknown. */
  get unsupported() {
    return this.status === 404 || this.status === 501 || this.code === 'MethodNotImplemented'
  }
}

/** A new, empty ballot in `did`'s repo: chosen people write, nobody else reads. */
export async function createBallot(did: string): Promise<string> {
  const skey = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const made = await call<{ space: string }>(did, 'com.atproto.space.createSpace', {
    body: { spaceType: NSID.ballot, skey, policy: { $type: 'com.atproto.memberspace.policy', publicRead: false, publicWrite: false } },
  })
  return made.space
}

/** A ballot's member list, through its owner's session. */
export const membersOf = (owner: string): BallotMembers => ({
  async list(space) {
    const out: { did: string; write: boolean }[] = []
    let cursor: string | undefined
    do {
      const page = await call<{ members: { did: string; write?: boolean }[]; cursor?: string }>(owner, 'com.atproto.memberspace.listMembers', {
        params: { space, limit: '1000', ...(cursor ? { cursor } : {}) },
      })
      out.push(...page.members.map((m) => ({ did: m.did, write: m.write === true })))
      cursor = page.members.length ? page.cursor : undefined
    } while (cursor)
    return out
  },
  put: (space, members) => call(owner, 'com.atproto.memberspace.putMembers', { body: { space, members } }).then(() => {}),
  remove: (space, dids) => call(owner, 'com.atproto.memberspace.removeMembers', { body: { space, dids } }).then(() => {}),
})

/** Writes `did`'s answer into a ballot from their own sign-in, and takes it in. */
export async function answerInBallot(did: string, space: string, record: Record<string, unknown>): Promise<void> {
  const written = await call<{ uri: string; cid: string }>(did, 'com.atproto.space.putRecord', {
    body: { space, repo: did, collection: NSID.response, rkey: BALLOT_KEY, record },
  })
  const taken = await engine.ingest({ action: 'update', did, collection: NSID.response, rkey: BALLOT_KEY, cid: written.cid, record, space })
  if (!taken.indexed) throw new Error(`That answer doesn’t fit this poll: ${taken.reason}`)
}

/**
 * Reads a private poll's ballot into the engine, as its owner, at most once a
 * minute. Answers count by when the owner's PDS recorded them, so reading late
 * changes nothing. Skipped when the console doesn't hold the owner's sign-in.
 */
const lastRead = new Map<string, number>()
export async function readBallot(survey: string, owner: string): Promise<boolean> {
  if (Date.now() - (lastRead.get(survey) ?? 0) < 60_000) return false
  if (!(await oauth.restore(owner).then(() => true, () => false))) return false
  lastRead.set(survey, Date.now())
  const reader = createHttpSpaceReader({
    delegationToken: async (space) =>
      (await call<{ token: string }>(owner, 'com.atproto.space.getDelegationToken', { params: { space } })).token,
  })
  return engine.syncBallot(survey, reader).then(
    () => true,
    (e) => {
      console.warn(`ballot read failed for ${survey}:`, (e as Error).message)
      return false
    },
  )
}

/** The survey as `viewer` sees it, with its ballot read in first if it has one. */
export async function viewWithBallot(uri: string, viewer?: string) {
  let [view] = await engine.getSurveys([uri], viewer)
  if (view?.record.settings?.ballot && (await readBallot(uri, view.did))) [view] = await engine.getSurveys([uri], viewer)
  return view
}

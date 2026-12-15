/**
 * Signing in, as a loopback OAuth client: the kind atproto allows for an app
 * running on your own machine, with no client metadata to host. The console
 * asks to write polls, answers, published results and the files people
 * attach to answers. Posting a poll for chosen people first asks for one
 * more: to keep your own private ballots, where it records their answers.
 * Nothing else.
 */
import { randomBytes } from 'node:crypto'
import { NodeOAuthClient, type NodeSavedSession, type NodeSavedState } from '@atproto/oauth-client-node'
import { kv } from './db.js'

const CALLBACK = 'http://127.0.0.1:5180/oauth/callback'
/** What signing in asks for. */
export const SCOPE = ['atproto', 'repo:space.atpoll.survey', 'repo:space.atpoll.response', 'repo:space.atpoll.results', 'blob:*/*'].join(' ')
/**
 * Your own ballots: make them, and record the answers to your polls for
 * chosen people. Asked only when you post one, because Bluesky warns about
 * any app keeping spaces in your account.
 */
const BALLOTS = 'space:space.atpoll.ballot?collection=space.atpoll.response&manage=create&manage=update&manage=delete'
export const SCOPE_WITH_BALLOTS = `${SCOPE} ${BALLOTS}`

/** One token refresh at a time per session. The console is one process, so a lock in memory is enough. */
const held = new Map<string, Promise<unknown>>()
async function requestLock<T>(name: string, fn: () => T | PromiseLike<T>): Promise<T> {
  while (held.has(name)) await held.get(name)!.catch(() => {})
  const run = Promise.resolve().then(fn)
  held.set(name, run)
  try {
    return await run
  } finally {
    held.delete(name)
  }
}

export const oauth = new NodeOAuthClient({
  requestLock,
  clientMetadata: {
    // Everything it may ask for; each sign-in asks for part of it.
    client_id: `http://localhost?redirect_uri=${encodeURIComponent(CALLBACK)}&scope=${encodeURIComponent(SCOPE_WITH_BALLOTS)}`,
    redirect_uris: [CALLBACK],
    scope: SCOPE_WITH_BALLOTS,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
    application_type: 'native',
    dpop_bound_access_tokens: true,
  },
  stateStore: kv<NodeSavedState>('oauth-state'),
  sessionStore: kv<NodeSavedSession>('oauth-session'),
})

/** Who a sign-in cookie names: kept server-side, so the cookie itself is only a random key. */
export type Viewer = { did: string; handle: string }
export const logins = kv<Viewer>('login')

/** A fresh, unguessable key for a sign-in cookie. */
export const loginKey = () => randomBytes(24).toString('base64url')

/**
 * Whether `did` has allowed the console to keep their ballots. Read from the
 * grant rather than matched as a string: the auth server names the account
 * in place of the default.
 */
export async function keepsBallots(did: string): Promise<boolean> {
  const session = await oauth.restore(did, false).catch(() => null)
  if (!session) return false
  const { scope } = await session.getTokenInfo(false)
  return scope.split(' ').some((s) => s.startsWith('space:space.atpoll.ballot?') && new URLSearchParams(s.split('?')[1]).getAll('manage').includes('create'))
}

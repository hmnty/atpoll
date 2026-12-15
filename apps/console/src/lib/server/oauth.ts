/**
 * Signing in, as a loopback OAuth client: the kind atproto allows for an app
 * running on your own machine, with no client metadata to host. The console
 * asks to write polls, answers, published results and the files people
 * attach to answers; to keep private ballots of its own; and to answer in
 * other people's ballots. Nothing else.
 */
import { randomBytes } from 'node:crypto'
import { NodeOAuthClient, type NodeSavedSession, type NodeSavedState } from '@atproto/oauth-client-node'
import { kv } from './db.js'

const CALLBACK = 'http://127.0.0.1:5180/oauth/callback'
export const SCOPE = [
  'atproto',
  'repo:space.atpoll.survey',
  'repo:space.atpoll.response',
  'repo:space.atpoll.results',
  'blob:*/*',
  // Your own ballots: make them, keep their member lists, read the answers.
  'space:space.atpoll.ballot?action=read&manage=create&manage=update&manage=delete',
  // Your answer in anyone's ballot, which you can read back but nobody else's.
  'space:space.atpoll.ballot?authority=*&collection=space.atpoll.response&action=read_self&action=create&action=update&action=delete',
].join(' ')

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
    client_id: `http://localhost?redirect_uri=${encodeURIComponent(CALLBACK)}&scope=${encodeURIComponent(SCOPE)}`,
    redirect_uris: [CALLBACK],
    scope: SCOPE,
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

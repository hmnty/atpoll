/**
 * Signing in, as a loopback OAuth client: the kind atproto allows for an app
 * running on your own machine, with no client metadata to host. The console
 * asks to write polls and votes, nothing else.
 */
import { randomBytes } from 'node:crypto'
import { NodeOAuthClient, type NodeSavedSession, type NodeSavedState } from '@atproto/oauth-client-node'
import { kv } from './db.js'

const CALLBACK = 'http://127.0.0.1:5180/oauth/callback'
export const SCOPE = 'atproto repo:space.atpoll.survey repo:space.atpoll.response'

export const oauth = new NodeOAuthClient({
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

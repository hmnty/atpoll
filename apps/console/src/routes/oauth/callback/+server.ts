import { redirect } from '@sveltejs/kit'
import { loginKey, logins, oauth } from '$lib/server/oauth.js'
import type { RequestHandler } from './$types'

export const GET: RequestHandler = async ({ url, cookies, locals }) => {
  let did: string
  let back: string | null
  try {
    ;({ session: { did }, state: back } = await oauth.callback(url.searchParams))
  } catch (e) {
    // A callback loaded twice (a refresh, the browser loading it again) finds
    // its one-time state used up. Already signed in, that's harmless.
    console.warn('[oauth] callback:', (e as Error).message)
    redirect(303, locals.viewer ? '/' : '/?signin=failed')
  }
  // The handle, for the header: from the public directory, since the session holds only the DID.
  const res = await fetch(`https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`).catch(() => null)
  const handle = res?.ok ? ((await res.json()) as { handle: string }).handle : did
  const key = loginKey()
  await logins.set(key, { did, handle })
  cookies.set('login', key, { path: '/', httpOnly: true, sameSite: 'lax', secure: false, maxAge: 60 * 60 * 24 * 30 })
  // Back where they were, after allowing ballots; the state was set by /oauth/ballots.
  redirect(303, back?.startsWith('/') && !back.startsWith('//') ? back : '/')
}

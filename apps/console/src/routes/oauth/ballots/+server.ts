import { redirect } from '@sveltejs/kit'
import { oauth, SCOPE_WITH_BALLOTS } from '$lib/server/oauth.js'
import type { RequestHandler } from './$types'

/** GET ?return=/path — asks the signed-in person to let the console keep their private ballots, then goes back. */
export const GET: RequestHandler = async ({ url, locals }) => {
  if (!locals.viewer) redirect(303, '/')
  const back = url.searchParams.get('return') ?? '/'
  const to = await oauth.authorize(locals.viewer.did, { scope: SCOPE_WITH_BALLOTS, state: back.startsWith('/') && !back.startsWith('//') ? back : '/' })
  redirect(303, to.toString())
}

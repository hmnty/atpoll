import { error, json } from '@sveltejs/kit'
import { listMembers } from '$lib/server/profiles.js'
import type { RequestHandler } from './$types'

/** GET ?url= — the people on a Bluesky list, to add to an audience. */
export const GET: RequestHandler = async ({ url, locals }) => {
  if (!locals.viewer) error(401, 'Sign in first.')
  const found = await listMembers(url.searchParams.get('url') ?? '')
  if (!found) error(404, 'We couldn’t read that list. Paste its link from Bluesky.')
  return json(found)
}

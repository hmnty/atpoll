import { error, redirect } from '@sveltejs/kit'
import { store } from '$lib/server/db.js'
import { profiles } from '$lib/server/profiles.js'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ params, locals }) => {
  if (!locals.viewer) redirect(303, '/')
  const [audience] = await store.getAudiences([params.id])
  if (!audience || audience.owner !== locals.viewer.did) error(404, 'No such audience.')
  const found = await profiles(audience.members)
  return {
    audience: { id: audience.id, name: audience.name },
    // Someone whose profile can't be read still stays in the audience, by DID.
    people: audience.members.map((did) => found.get(did) ?? { did, handle: did }),
  }
}

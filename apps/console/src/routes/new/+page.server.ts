import { redirect } from '@sveltejs/kit'
import { engine } from '$lib/server/db.js'
import { keepsBallots } from '$lib/server/oauth.js'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.viewer) redirect(303, '/')
  const audiences = await engine.listAudiences(locals.viewer.did)
  return { ballots: await keepsBallots(locals.viewer.did), audiences: audiences.map((a) => ({ id: a.id, name: a.name, size: a.members.length })).sort((a, b) => a.name.localeCompare(b.name)) }
}

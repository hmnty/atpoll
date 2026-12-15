import { error } from '@sveltejs/kit'
import { NSID } from '@atpoll/lexicons'
import { viewWithBallot } from '$lib/server/ballot.js'
import { engine } from '$lib/server/db.js'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ params, locals }) => {
  const uri = `at://${params.did}/${NSID.survey}/${params.rkey}`
  const view = await viewWithBallot(uri, locals.viewer?.did)
  if (!view) error(404, 'No such poll here. A poll made elsewhere shows once the console has seen it on the network.')
  // A poll for chosen people shows only a lock to everyone else.
  const me = locals.viewer?.did
  const locked = view.record.settings?.access === 'invite' && !view.viewer?.isOwner && !(me && (await engine.invitees(uri)).has(me))
  return locked ? { view: { ...view, record: { ...view.record, pages: [] }, results: undefined }, locked } : { view, locked }
}

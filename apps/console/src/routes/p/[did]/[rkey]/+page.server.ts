import { error } from '@sveltejs/kit'
import { NSID } from '@atpoll/lexicons'
import { engine } from '$lib/server/db.js'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ params, locals }) => {
  const uri = `at://${params.did}/${NSID.survey}/${params.rkey}`
  const [view] = await engine.getSurveys([uri], locals.viewer?.did)
  if (!view) error(404, 'No such poll here. A poll made elsewhere shows once the console has seen it on the network.')
  return { view, mine: view.did === locals.viewer?.did }
}

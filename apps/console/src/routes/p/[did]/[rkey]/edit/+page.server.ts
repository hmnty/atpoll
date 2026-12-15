import { error, redirect } from '@sveltejs/kit'
import { NSID } from '@atpoll/lexicons'
import { engine } from '$lib/server/db.js'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ params, locals }) => {
  if (!locals.viewer) redirect(303, '/')
  const uri = `at://${params.did}/${NSID.survey}/${params.rkey}`
  const [view] = await engine.getSurveys([uri], locals.viewer.did)
  if (!view) error(404, 'No such poll here.')
  if (view.did !== locals.viewer.did) error(403, 'Only the person who made it can change it.')
  return { uri, record: view.record, answered: view.results?.total ?? 0 }
}

import { error, json } from '@sveltejs/kit'
import { NSID } from '@atpoll/lexicons'
import { engine } from '$lib/server/db.js'
import { write } from '$lib/server/repo.js'
import type { RequestHandler } from './$types'

/** POST { survey } — end the signed-in person's own poll now. Every vote stays. */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in first.')
  const { survey } = (await request.json()) as { survey: string }
  const [view] = await engine.getSurveys([survey], locals.viewer.did)
  if (!view || view.did !== locals.viewer.did) error(403, 'Only the person who made a poll can end it.')
  const now = new Date().toISOString()
  const record = { ...view.record, settings: { ...view.record.settings, closesAt: now }, updatedAt: now }
  await write(locals.viewer.did, NSID.survey, record as unknown as Record<string, unknown>, survey.split('/').at(-1)!)
  return json({ ok: true })
}

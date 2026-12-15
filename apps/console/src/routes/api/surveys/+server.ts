import { error, json } from '@sveltejs/kit'
import { checkSurvey, NSID, type Survey } from '@atpoll/lexicons'
import { engine } from '$lib/server/db.js'
import { write } from '$lib/server/repo.js'
import type { RequestHandler } from './$types'

/**
 * POST { survey, uri? } — a new survey in the signed-in person's repo, or a
 * new version of one of theirs at `uri`. Answers with where it lives.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in first.')
  const me = locals.viewer.did
  const body = (await request.json()) as { survey: Survey; uri?: string }
  if (body.survey.settings?.access === 'invite') error(400, 'Surveys for chosen people need private ballots, which come next.')
  const [problem] = checkSurvey(body.survey)
  if (problem) error(400, `This can’t be posted yet: ${problem}.`)

  const now = new Date().toISOString()
  let rkey: string | undefined
  let createdAt = now
  if (body.uri) {
    const [view] = await engine.getSurveys([body.uri], me)
    if (!view || view.did !== me) error(403, 'Only the person who made it can change it.')
    rkey = body.uri.split('/').at(-1)
    createdAt = view.record.createdAt
  }
  const record = { ...body.survey, $type: NSID.survey, createdAt, ...(rkey ? { updatedAt: now } : {}) }
  const { uri } = await write(me, NSID.survey, record as unknown as Record<string, unknown>, rkey)
  const [, , did, , key] = uri.split('/')
  return json({ path: `/p/${did}/${key}` })
}

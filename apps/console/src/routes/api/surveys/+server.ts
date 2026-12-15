import { error, json } from '@sveltejs/kit'
import { checkSurvey, NSID, type Survey } from '@atpoll/lexicons'
import { engine } from '$lib/server/db.js'
import { write } from '$lib/server/repo.js'
import { pathOf, postSurvey } from '$lib/server/surveys.js'
import type { RequestHandler } from './$types'

/**
 * POST { survey, uri?, dids?, audiences? } — a new survey in the signed-in
 * person's repo (for chosen people, with a private ballot), or a new version
 * of one of theirs at `uri`. Answers with where it lives.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in first.')
  const me = locals.viewer.did
  const body = (await request.json()) as { survey: Survey; uri?: string; dids?: string[]; audiences?: string[] }
  const [problem] = checkSurvey(body.survey)
  if (problem) error(400, `This can’t be posted yet: ${problem}.`)

  const now = new Date().toISOString()
  if (!body.uri) {
    const invite = body.survey.settings?.access === 'invite'
    if (invite && !body.dids?.length && !body.audiences?.length) error(400, 'Add the people who can answer.')
    const record = { ...body.survey, $type: NSID.survey, createdAt: now }
    return json({ path: pathOf(await postSurvey(me, record, { dids: body.dids ?? [], audiences: body.audiences ?? [] })) })
  }

  // A new version: who answers, the ballot and when it was made stay as they were.
  const [view] = await engine.getSurveys([body.uri], me)
  if (!view || view.did !== me) error(403, 'Only the person who made it can change it.')
  const { access, privacy, ballot } = view.record.settings ?? {}
  const settings = { ...body.survey.settings, ...(access ? { access } : {}), ...(privacy ? { privacy } : {}), ...(ballot ? { ballot } : {}) }
  const record = { ...body.survey, settings, $type: NSID.survey, createdAt: view.record.createdAt, updatedAt: now }
  const { uri } = await write(me, NSID.survey, record as unknown as Record<string, unknown>, body.uri.split('/').at(-1))
  return json({ path: pathOf(uri) })
}

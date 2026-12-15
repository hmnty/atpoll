import { error, json } from '@sveltejs/kit'
import { type SimplePollInput, simplePoll, simplePollProblem } from '@atpoll/lexicons'
import { pathOf, postSurvey } from '$lib/server/surveys.js'
import type { RequestHandler } from './$types'

/**
 * POST { input, dids?, audiences? } — a new poll in the signed-in person's
 * repo; for chosen people, with a private ballot. Answers with where it lives.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in first.')
  const { input, dids = [], audiences = [] } = (await request.json()) as { input: SimplePollInput; dids?: string[]; audiences?: string[] }
  const problem = simplePollProblem(input, { options: 6, option: 100, days: 90 })
  if (problem) error(400, problem)
  if (input.access === 'invite' && !dids.length && !audiences.length) error(400, 'Add the people who can vote.')
  if (input.access !== 'invite' && input.access !== 'public') error(400, 'Choose who can vote.')
  const uri = await postSurvey(locals.viewer.did, simplePoll(input), { dids, audiences })
  return json({ path: pathOf(uri) })
}

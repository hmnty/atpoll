import { error, json } from '@sveltejs/kit'
import { NSID, type SimplePollInput, simplePoll, simplePollProblem } from '@atpoll/lexicons'
import { write } from '$lib/server/repo.js'
import type { RequestHandler } from './$types'

/** POST { input } — a new poll in the signed-in person's repo. Answers with where it lives. */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in first.')
  const { input } = (await request.json()) as { input: SimplePollInput }
  const problem = simplePollProblem(input, { options: 6, option: 100, days: 90 })
  if (problem) error(400, problem)
  if (input.access === 'invite') error(400, 'Polls for chosen people need private ballots, which come next.')
  const { uri } = await write(locals.viewer.did, NSID.survey, simplePoll({ ...input, access: 'public' }) as unknown as Record<string, unknown>)
  const [, , did, , rkey] = uri.split('/')
  return json({ path: `/p/${did}/${rkey}` })
}

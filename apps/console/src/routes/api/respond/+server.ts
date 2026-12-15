import { error, json } from '@sveltejs/kit'
import { type Answer, checkResponse, NSID, responseKey } from '@atpoll/lexicons'
import { engine } from '$lib/server/db.js'
import { answerInBallot, BallotError } from '$lib/server/ballot.js'
import { write } from '$lib/server/repo.js'
import type { RequestHandler } from './$types'

type Status = 'inProgress' | 'complete' | 'disqualified'

/**
 * POST { survey, answers, status, page? } — the signed-in person's answers,
 * in their own repo. A vote is a response with one answer. A draft
 * (`inProgress`) keeps `page`, where they pick up again.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
  if (!locals.viewer) error(401, 'Sign in to answer.')
  const body = (await request.json()) as { survey: string; answers: Answer[]; status?: Status; page?: string }
  const status = body.status ?? 'complete'
  if (!['inProgress', 'complete', 'disqualified'].includes(status)) error(400, 'Unknown status.')
  const [view] = await engine.getSurveys([body.survey], locals.viewer.did)
  if (!view) error(404, 'That poll is gone.')
  if (!view.viewer?.mayAnswer) error(403, 'This poll isn’t taking answers from you.')
  if (status === 'inProgress' && !view.record.settings?.allowResume) error(400, 'This survey doesn’t keep drafts.')

  if (status === 'complete' && !checkResponse(view.record, { answers: body.answers }).valid) {
    error(400, 'Some answers don’t fit the questions. Check them and try again.')
  }

  const now = new Date().toISOString()
  const previous = view.viewer.response?.record
  const record = {
    $type: NSID.response,
    survey: { uri: view.uri, cid: view.cid },
    answers: body.answers,
    status,
    ...(status === 'inProgress' && body.page ? { page: body.page } : {}),
    createdAt: previous?.createdAt ?? now,
    ...(previous ? { updatedAt: now } : {}),
  }
  // A private poll's answers go in its ballot; a public one's in the person's repo.
  const ballot = view.record.settings?.privacy === 'private' ? view.record.settings.ballot : undefined
  if (ballot) {
    await answerInBallot(locals.viewer.did, ballot, record).catch((e) => {
      if (e instanceof BallotError && e.unsupported) error(400, 'Your account’s host doesn’t do private ballots yet.')
      throw e
    })
  } else {
    await write(locals.viewer.did, NSID.response, record, await responseKey(view.uri))
  }
  return json({ ok: true })
}
